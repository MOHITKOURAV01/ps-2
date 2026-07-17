import express from "express"
import http from "http"
import dotenv from "dotenv"
import { Server } from "socket.io"
import axios from "axios"

dotenv.config()

import mongoose from "mongoose"
import User from "./models/user.models.js"
import Booking from "./models/booking.models.js"

await mongoose.connect(process.env.MONGODB_URL)
const app=express()
app.use(express.json())
const server=http.createServer(app)
const port=process.env.PORT || 5000

const io=new Server(server,{
    cors:{
        origin:process.env.NEXT_BASE_URL
    }
})



app.post("/emit", async (req, res) => {
  const { userId, event, data } = req.body;

  try {
    const user = await User.findById(userId);

    if (user?.socketId) {
      io.to(user.socketId).emit(event, data);
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

io.on("connection", (socket) => {

  socket.on("identity", async (userId) => {

    socket.userId = userId

    await User.findByIdAndUpdate(userId, {
      socketId: socket.id,
      isOnline: true
    })

  })

// server.js — sab jagah ek hi format rakho

socket.on("join-booking", (bookingId) => {
  console.log("joining room:", `booking-${bookingId}`);
  socket.join(`booking-${bookingId}`);  // ← prefix add karo
});

socket.on("driver-location-update", async (data) => {
  if (!socket.userId || !data?.bookingId) return;

  // Only the assigned driver may publish location for a booking.
  const booking = await Booking.findById(data.bookingId).select("driver");
  if (!booking || booking.driver?.toString() !== socket.userId) return;

  io.to(`booking-${data.bookingId}`).emit("driver-location", {
    latitude: data.latitude,
    longitude: data.longitude,
    status: "arriving"
  });
});

socket.on("chat-message", async (msg) => {
  if (!socket.userId || !msg?.rideId) return;

  // Only the rider or the driver on the booking may post to its chat room.
  const booking = await Booking.findById(msg.rideId).select("user driver");
  if (!booking) return;

  const participants = [booking.user?.toString(), booking.driver?.toString()];
  if (!participants.includes(socket.userId)) return;

  io.to(`booking-${msg.rideId}`).emit("chat-message", msg);
});

  socket.on("update-location", async ({ latitude, longitude }) => {

    if (!socket.userId) return

    await User.findByIdAndUpdate(socket.userId, {
      location: {
        type: "Point",
        coordinates: [longitude, latitude]
      }
    })

  })
 

  socket.on("disconnect", async () => {

    if (!socket.userId) return

    await User.findByIdAndUpdate(socket.userId, {
      isOnline: false,
      socketId: null
    })

  })

})






server.listen(port,()=>{
    console.log("server started at",port)
})