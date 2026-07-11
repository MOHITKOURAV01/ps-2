import ChatMessage from "@/models/chatMessage.model"
import Booking from "@/models/booking.model"
import connectDb from "@/lib/db"
import { auth } from "@/auth"
import { NextResponse } from "next/server"

export async function POST(
 req:Request
){
 try {
  const session = await auth()
  if (!session?.user) {
   return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
  }

  const {rideId}=await req.json()
  if (!rideId) {
   return NextResponse.json({ message: "rideId is required" }, { status: 400 })
  }

  await connectDb()

  const booking = await Booking.findById(rideId).select("user driver")
  if (!booking) {
   return NextResponse.json({ message: "Booking not found" }, { status: 404 })
  }

  const userId = session.user.id
  const isParticipant =
   booking.user?.toString() === userId ||
   booking.driver?.toString() === userId
  if (!isParticipant) {
   return NextResponse.json({ message: "Forbidden" }, { status: 403 })
  }

  const messages=await ChatMessage
  .find({rideId})
  .sort({createdAt:1})

  return NextResponse.json({
   messages
  })
 } catch (error) {
  console.error("Chat get-all error:", error)
  return NextResponse.json({ message: "Failed to load messages" }, { status: 500 })
 }
}
