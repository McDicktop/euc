const { ordersQueue } = require('../config');
const { sleep } = require("../utils/retry");
const { processOrderCreated } = require('../services/order.service')
const mongoose = require("mongoose");

function parseEvent(message) {
    const event = JSON.parse(message.content.toString())
    if ( 
        !event.eventId || 
        typeof event?.eventId !== 'string' || 
        event?.type !== 'order.created' ||
        !mongoose.isValidObjectId(event?.payload?.orderId)
    ) {
        throw new Error("Некорректное событие")
    }

    return event;
}

async function handleMessage(channel, message) {
    if(!message) return;
    let event;
    
    try {
        event = parseEvent(message)
    } catch (error) {
        console.error('Сообщение отклонено:', error.message);
        channel.nack(message, false, false);
        return;
    }

    try {
        const { duplicate } = await processOrderCreated(event);
        console.log(duplicate ? `Событие ${event.eventId} уже было обработано` : `Заказ ${event.eventId} обработан`)
        channel.ack(message)
    } catch (error) {
        console.error('Ошибка обработки:', error);
        channel.nack(message, false, true);
    }
}

function startOrderConsumer(channel) {
    return channel.consume(ordersQueue, (message) => {
        handleMessage(channel, message).catch((error) => {
            console.error('Ошибка канала потребителя:', error);
            process.exit(1);
        })
    }, {noAck: false}).then(() => console.log('Потребитель был запущен'))
}


module.exports = { startOrderConsumer };