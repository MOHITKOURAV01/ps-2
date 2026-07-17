import { NextResponse } from "next/server";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import { auth } from "@/auth";
import axios from "axios";

export async function POST(req: Request) {
  await connectDb();

  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const {
    driverId,
    vehicleId,
    pickupAddress,
    dropAddress,
    pickupLocation,
    dropLocation,
    fare,
    mobileNumber, // This is user's mobile number from frontend
  } = body;

  if (
    !driverId ||
    !vehicleId ||
    !pickupLocation?.coordinates ||
    !dropLocation?.coordinates
  ) {
    return NextResponse.json(
      { message: "Missing required fields" },
      { status: 400 }
    );
  }

  // Get driver's mobile number from database
  const driver = await User.findById(driverId).select("mobileNumber");
  
  if (!driver) {
    return NextResponse.json(
      { message: "Driver not found" },
      { status: 404 }
    );
  }

  const ACTIVE_STATUSES = [
    "requested",
    "awaiting_payment",
    "confirmed",
    "started",
  ];

  // Prevent duplicate active booking for the same user.
  const existing = await Booking.findOne({
    user: session.user.id,
    status: { $in: ACTIVE_STATUSES },
  });

  if (existing) {
    return NextResponse.json({ success: true, booking: existing });
  }

  // Don't offer a driver who is already busy with another ride.
  const driverBusy = await Booking.findOne({
    driver: driverId,
    status: { $in: ACTIVE_STATUSES },
  });

  if (driverBusy) {
    return NextResponse.json(
      { message: "Driver is currently unavailable" },
      { status: 409 }
    );
  }

  let booking;
  try {
    booking = await Booking.create({
      user: session.user.id,
      driver: driverId,
      vehicle: vehicleId,
      pickupAddress,
      dropAddress,
      pickupLocation,
      dropLocation,
      fare,
      userMobileNumber: mobileNumber, // Mobile number from frontend (user's)
      driverMobileNumber: driver.mobileNumber, // Mobile number from database (driver's)
      status: "requested",
    });
  } catch (err: unknown) {
    // The partial unique indexes on booking.model reject a concurrent duplicate
    // (e.g. a double-clicked "Book" button, or two users racing for the same
    // driver). Recover the request the winner created instead of returning a 500.
    if (
      typeof err === "object" &&
      err !== null &&
      (err as { code?: number }).code === 11000
    ) {
      const current = await Booking.findOne({
        user: session.user.id,
        status: { $in: ACTIVE_STATUSES },
      });

      if (current) {
        return NextResponse.json({ success: true, booking: current });
      }

      return NextResponse.json(
        { message: "Driver is currently unavailable" },
        { status: 409 }
      );
    }

    throw err;
  }

  try {
    await axios.post(`${process.env.NEXT_PUBLIC_SOCKET_SERVER}/emit`, {
      userId: driverId,
      event: "new-booking",
      data: booking,
    });
  } catch {
    // The booking is saved; a socket-server hiccup shouldn't fail the request.
    // The driver still picks it up from the pending list on next load.
  }

  return NextResponse.json({ success: true, booking });
}