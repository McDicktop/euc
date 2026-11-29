
const { sleep } = require("../utils/retry")
const Outbox = require("../models/outbox.model")
const { publishEvent } = require('../services/event-publisher.service')


async function publisPendinghEvents(channel) {
    const events = await Outbox.find({ publishedAt: null }).sort({ createdAt: 1 }).limit(50).lean();
    for (const event of events) {
        await publishEvent(channel, event); // публикуем событие и если нет ошибки - значит опубликовали
        await Outbox.updateOne({ _id: event._id }, { $set: { publishedAt: new Date() } });
        console.log(`Событие ${event.eventId} опубликовано`)
    }
}

async function runOutboxWorker(channel) {
    console.log("Воркер начал доставку событий в брокер")
    for(;;) {
        try {
            await publisPendinghEvents(channel)
        } catch (error) {
            console.error('Ошибка публикации outbox-событий:', error.message)
        }

        await sleep(2000);
    }
}

module.exports = { runOutboxWorker }

// -> api -> rabbit ->  service
//     |
//     |
//     DB


// outbox +
// inbox 