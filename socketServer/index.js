import express from "express"
import http from "http"
import dotenv from "dotenv"
import { Server } from "socket.io"
import axios from "axios"

dotenv.config()

import mongoose from "mongoose"
import User from "./models/user.models.js"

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

// Per-user timestamp of the last persisted location, used to throttle
// update-location writes to the database.
const LOCATION_UPDATE_INTERVAL_MS = 10 * 1000
const lastLocationWrite = new Map()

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

socket.on("driver-location-update", (data) => {
  io.to(`booking-${data.bookingId}`)   // ✅ already sahi
    .emit("driver-location", {
      latitude: data.latitude,
      longitude: data.longitude,
      status: "arriving"
    });
});

socket.on("chat-message", (msg) => {
  console.log("chat to room:", `booking-${msg.rideId}`);
  io.to(`booking-${msg.rideId}`).emit("chat-message", msg);  // ← prefix add karo
});

  socket.on("update-location", async ({ latitude, longitude }) => {

    if (!socket.userId) return

    // Server-side throttle: the client sends every 10s, but a custom script
    // could spam this and hammer the database with writes. Drop updates that
    // arrive within the window regardless of the client.
    const now = Date.now()
    const last = lastLocationWrite.get(socket.userId) || 0
    if (now - last < LOCATION_UPDATE_INTERVAL_MS) return
    lastLocationWrite.set(socket.userId, now)

    await User.findByIdAndUpdate(socket.userId, {
      location: {
        type: "Point",
        coordinates: [longitude, latitude]
      }
    })

  })
 

  socket.on("disconnect", async () => {

    if (!socket.userId) return

    lastLocationWrite.delete(socket.userId)

    await User.findByIdAndUpdate(socket.userId, {
      isOnline: false,
      socketId: null
    })

  })

})






server.listen(port,()=>{
    console.log("server started at",port)
})