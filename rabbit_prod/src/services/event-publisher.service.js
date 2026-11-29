const { ordersQueue } = require('../config');

function publishEvent(channel, event) {
   const body = Buffer.from(JSON.stringify({ eventId: event.eventId, type: event.type, payload: event.payload }))

   return new Promise((resolve, reject) => {
        channel.sendToQueue(
            ordersQueue, 
            body, 
            { persistent: true, messageId: event.eventId },
            ( error ) => error ? reject(error) : resolve()
        )
   })
}

module.exports = { publishEvent }



// client -> producer (outbox) -> broker(persistent) -> consumer (inbox)


// queue - ram <- storage
// storage - disk 


// channel.sendToQueue(
//         QUEUE,
//         Buffer.from(JSON.stringify(order)),
//         { persistent: true }
//     )