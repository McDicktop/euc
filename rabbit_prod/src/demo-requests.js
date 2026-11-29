// Демо-скрипт: шлёт запросы к сервису заказов и показывает, как заказ проходит весь путь.
//
// Запуск (нужен Node 18+, внешние пакеты не нужны):
//   node demo-requests.js          - создаст 3 заказа
//   node demo-requests.js 10       - создаст 10 заказов
//   BASE_URL=http://localhost:8080 node demo-requests.js
//
// Перед запуском должен работать сервер (node src/index.js), а также MongoDB и RabbitMQ.
// Рядом смотри в логи сервера: там будут строки про публикацию и обработку событий.

const BASE = process.env.BASE_URL || "http://localhost:8080"
const COUNT = Number(process.argv[2]) || 3
const WAIT_SECONDS = 15

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Отправляет запрос и печатает, что ушло и что вернулось
async function call(method, path, body, { quiet = false } = {}) {
    const options = { method, headers: {} }
    if (body !== undefined) {
        options.headers["Content-Type"] = "application/json"
        options.body = JSON.stringify(body)
    }

    if (!quiet) {
        console.log(`\n→ ${method} ${path}` + (body !== undefined ? ` ${JSON.stringify(body)}` : ""))
    }

    const res = await fetch(BASE + path, options)
    const text = await res.text()

    let data = null
    try {
        data = text ? JSON.parse(text) : null
    } catch {
        data = text
    }

    if (!quiet) {
        console.log(`← ${res.status}`, text ? text.slice(0, 200) : "(пустое тело ответа)")
    }

    return { status: res.status, data }
}

// Достаёт из общего списка только заказы этого запуска (по префиксу в названии товара)
async function listMyOrders(tag) {
    const { data } = await call("GET", "/orders", undefined, { quiet: true })
    return data.filter((order) => order.product.startsWith(tag))
}

function printOrders(orders) {
    console.table(
        orders.map((o) => ({ product: o.product, quantity: o.quantity, status: o.status }))
    )
}

async function main() {
    const tag = `demo-${Date.now()}`

    console.log(`Сервер: ${BASE}`)

    // Шаг 1. Неверные запросы. Их должен остановить controller, до сервиса и базы они не дойдут.
    console.log("\n=== Шаг 1. Неверные данные (ждём 400) ===")
    await call("POST", "/orders", { product: "", quantity: 1 })
    await call("POST", "/orders", { product: "Кофе", quantity: 0 })
    await call("POST", "/orders", { product: "Кофе", quantity: "5" })

    // Шаг 2. Верные запросы. Заказ и событие в outbox записываются в Mongo одной транзакцией.
    console.log(`\n=== Шаг 2. Создаём заказов: ${COUNT} ===`)
    for (let i = 1; i <= COUNT; i++) {
        await call("POST", "/orders", { product: `${tag}-${i}`, quantity: i })
    }

    // Шаг 3. Сразу смотрим список. Заказы уже есть, но статус ещё created:
    // worker не успел отправить событие, consumer не успел его обработать.
    console.log("\n=== Шаг 3. Список заказов сразу после создания ===")
    printOrders(await listMyOrders(tag))

    // Шаг 4. Ждём и смотрим, как статусы меняются на processed.
    console.log(`\n=== Шаг 4. Ждём обработки (до ${WAIT_SECONDS} сек) ===`)
    let orders = []
    for (let second = 1; second <= WAIT_SECONDS; second++) {
        await sleep(1000)
        orders = await listMyOrders(tag)
        const done = orders.filter((o) => o.status === "processed").length
        console.log(`${String(second).padStart(2)} сек: обработано ${done} из ${orders.length}`)
        if (done === orders.length) break
    }

    console.log("\n=== Итог ===")
    printOrders(orders)

    if (orders.some((o) => o.status !== "processed")) {
        console.log(
            "Не все заказы стали processed. Смотри логи сервера: ошибки consumer'а видны там."
        )
    }
}

main().catch((error) => {
    console.error("\nСкрипт упал:", error.cause?.code || error.message)
    console.error("Проверь, что сервер запущен и порт совпадает с BASE_URL.")
    process.exit(1)
})