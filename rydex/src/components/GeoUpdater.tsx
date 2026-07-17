"use client";

import { getSocket } from "@/lib/socket";
import React, { useEffect, useRef } from "react";

function GeoUpdater({ userId }: { userId: string | undefined }) {
  const socketRef = useRef<any>(null);
  const lastSentRef = useRef<number>(0);

  useEffect(() => {
    if (!userId) return;
    if (!navigator.geolocation) return;

    const socket = getSocket();
    socketRef.current = socket;

    // Re-announce identity on every (re)connect. socket.userId lives on a
    // single server connection, and the auto-reconnecting socket comes back as
    // a fresh connection with no id — so emitting only once on mount leaves
    // update-location (and anything else guarded by socket.userId) dead after
    // any reconnect.
    const sendIdentity = () => socket.emit("identity", userId);
    if (socket.connected) sendIdentity();
    socket.on("connect", sendIdentity);

    const watcher = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();

        // 🔥 Throttle: send only every 10 seconds
        if (now - lastSentRef.current < 10000) return;

        lastSentRef.current = now;

        socketRef.current.emit("update-location", {
          userId,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => console.log(err),
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
      }
    );

    return () => {
      socket.off("connect", sendIdentity);
      navigator.geolocation.clearWatch(watcher);
    };
  }, [userId]);

  return null;
}

export default GeoUpdater;