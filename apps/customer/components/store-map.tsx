// Owner: Rohan (P2 / Leaflet map and synchronized store selection)
"use client";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import type { Store } from "@sasta/contracts";
import "leaflet/dist/leaflet.css";
export default function StoreMap({
  stores,
  selected,
  onSelect,
}: {
  stores: Store[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  if (!stores.length) return <p>No stores available in this area.</p>;
  return (
    <MapContainer
      key={`${stores[0].lat}:${stores[0].lng}`}
      center={[stores[0].lat, stores[0].lng]}
      zoom={13}
      scrollWheelZoom={false}
      style={{ height: 320, borderRadius: 16 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {stores.map((store) => (
        <CircleMarker
          key={store.store_id}
          center={[store.lat, store.lng]}
          radius={selected === store.store_id ? 14 : 9}
          pathOptions={{
            color: selected === store.store_id ? "#b85c00" : "#146c43",
          }}
          eventHandlers={{ click: () => onSelect(store.store_id) }}
        >
          <Popup>{store.store_name}</Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
