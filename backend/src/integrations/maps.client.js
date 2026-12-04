'use strict';

/**
 * Distance & Geolocation utilities (Local mathematical fallback, No Google Maps API required).
 */

function calculateHaversineDistance(origin, destination) {
  if (!origin?.lat || !origin?.lng || !destination?.lat || !destination?.lng) {
    return { distanceMeters: 0, durationSeconds: 0 };
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth's radius in meters

  const dLat = toRad(destination.lat - origin.lat);
  const dLng = toRad(destination.lng - origin.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(origin.lat)) *
      Math.cos(toRad(destination.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceMeters = Math.round(R * c);

  // Estimate duration based on average city speed of ~25 km/h (~6.94 m/s)
  const durationSeconds = Math.round(distanceMeters / 6.94);

  return {
    distanceMeters,
    durationSeconds,
  };
}

async function geocodeAddress(address) {
  return {
    lat: 28.6139,
    lng: 77.209,
    formattedAddress: typeof address === 'string' ? address : 'Delhi, India',
  };
}

async function getDistance(origin, destination) {
  return calculateHaversineDistance(origin, destination);
}

module.exports = { geocodeAddress, getDistance, calculateHaversineDistance };
