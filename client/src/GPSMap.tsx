
import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap
} from "react-leaflet";
import L from "leaflet";

export type GPSLocation = {
  id?: string;
  vehicle_id?: string;
  registration_no: string;
  latitude: number | string;
  longitude: number | string;
  speed_kph?: number | string | null;
  heading?: number | string | null;
  recorded_at?: string;
  source?: string;
};

type GPSMapProps = {
  locations: GPSLocation[];
};

function FitLocations({ locations }: GPSMapProps) {
  const map = useMap();

  useEffect(() => {
    const valid = locations.filter((item) => {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);

      return (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      );
    });

    if (valid.length === 1) {
      map.setView(
        [Number(valid[0].latitude), Number(valid[0].longitude)],
        14
      );
    } else if (valid.length > 1) {
      const bounds = L.latLngBounds(
        valid.map((item) => [
          Number(item.latitude),
          Number(item.longitude)
        ] as L.LatLngTuple)
      );

      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
  }, [locations, map]);

  return null;
}

export default function GPSMap({ locations }: GPSMapProps) {
  const validLocations = locations.filter((item) => {
    const lat = Number(item.latitude);
    const lng = Number(item.longitude);

    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  });

  return (
    <div className="gps-map">
      <MapContainer
        center={[20.5937, 78.9629]}
        zoom={5}
        scrollWheelZoom
        style={{ height: "440px", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitLocations locations={validLocations} />

        {validLocations.map((location, index) => (
          <CircleMarker
            key={location.id || location.vehicle_id || index}
            center={[
              Number(location.latitude),
              Number(location.longitude)
            ]}
            radius={9}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: "#2563eb",
              fillOpacity: 1
            }}
          >
            <Popup>
              <strong>{location.registration_no}</strong>
              <br />
              Speed: {Number(location.speed_kph || 0).toFixed(1)} km/h
              <br />
              Heading: {location.heading ?? "—"}°
              <br />
              Source: {location.source || "Unknown"}
              <br />
              Last update:{" "}
              {location.recorded_at
                ? new Date(location.recorded_at).toLocaleString()
                : "Unknown"}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
