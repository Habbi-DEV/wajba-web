import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { cx } from './ui';

const pin = L.divIcon({ className: '', html: '<div class="map-pin"></div>', iconSize: [28, 28], iconAnchor: [14, 28] });
const pinDark = L.divIcon({ className: '', html: '<div class="map-pin map-pin-dark"></div>', iconSize: [28, 28], iconAnchor: [14, 28] });

export interface LatLng { lat: number; lng: number }

function Recenter({ lat, lng }: LatLng) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
}

function ClickHandler({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export default function MapPicker({
  value,
  center,
  onChange,
  readOnly = false,
  className = 'h-56',
  zoom = 13,
  secondary,
}: {
  value: LatLng | null;
  center: LatLng;
  onChange?: (p: LatLng) => void;
  readOnly?: boolean;
  className?: string;
  zoom?: number;
  secondary?: LatLng | null;
}) {
  const c = value ?? center;
  return (
    <div className={cx('isolate overflow-hidden rounded-3xl border border-zinc-200 dark:border-zinc-800', className)}>
      <MapContainer center={[c.lat, c.lng]} zoom={zoom} scrollWheelZoom={false} className="size-full">
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        <Recenter lat={c.lat} lng={c.lng} />
        {!readOnly && onChange && <ClickHandler onPick={onChange} />}
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            icon={pin}
            draggable={!readOnly}
            eventHandlers={{
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng();
                onChange?.({ lat: ll.lat, lng: ll.lng });
              },
            }}
          />
        )}
        {secondary && <Marker position={[secondary.lat, secondary.lng]} icon={pinDark} />}
      </MapContainer>
    </div>
  );
}
