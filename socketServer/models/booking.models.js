import mongoose, { Schema } from "mongoose";

// Minimal projection of the booking document. The Next.js app owns the full
// schema; the socket server only needs the participants and status so it can
// authorise realtime events before relaying them to a room.
const BookingSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    driver: { type: Schema.Types.ObjectId, ref: "User" },
    status: { type: String },
  },
  { timestamps: true, strict: false }
);

const Booking =
  mongoose.models.Booking || mongoose.model("Booking", BookingSchema);

export default Booking;
