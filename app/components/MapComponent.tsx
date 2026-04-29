"use client";

import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';


interface MapProps {
    donorCoords: [number, number];
    receiverCoords?: [number, number];
    volunteerCoords?: [number, number];
    donorName: string;
    receiverName?: string;
    volunteerName?: string;
}

// Fix for default marker icons in Leaflet with Next.js
const DefaultIcon = L.icon({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
});

const VolunteerIcon = L.icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

// Component to auto-fit the map to markers
function MapResizer({ coords }: { coords: [number, number][] }) {
    const map = useMap();
    useEffect(() => {
        const validCoords = coords.filter(c => c && c[0] && c[1]);
        if (validCoords.length > 0) {
            const bounds = L.latLngBounds(validCoords as L.LatLngExpression[]);
            map.fitBounds(bounds, { padding: [50, 50] });
        }
    }, [coords, map]);
    return null;
}

export default function MapComponent({ donorCoords, receiverCoords, volunteerCoords, donorName, receiverName, volunteerName }: MapProps) {
    const allCoords: [number, number][] = [donorCoords];
    if (receiverCoords) allCoords.push(receiverCoords);
    if (volunteerCoords) allCoords.push(volunteerCoords);

    return (
        <div style={{ height: '300px', width: '100%', borderRadius: '1.25rem', overflow: 'hidden', border: '2px solid var(--surface-border)', marginBottom: '1.5rem' }}>
            <MapContainer 
                center={donorCoords} 
                zoom={13} 
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={false}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                
                <Marker position={donorCoords}>
                    <Popup>
                        <strong>Donor: {donorName}</strong><br />
                        Pickup Location
                    </Popup>
                </Marker>

                {receiverCoords && (
                    <Marker position={receiverCoords}>
                        <Popup>
                            <strong>Receiver: {receiverName}</strong><br />
                            Delivery Location
                        </Popup>
                    </Marker>
                )}

                {volunteerCoords && (
                    <Marker position={volunteerCoords} icon={VolunteerIcon}>
                        <Popup>
                            <strong>Volunteer: {volunteerName}</strong><br />
                            Current Location
                        </Popup>
                    </Marker>
                )}

                {donorCoords && receiverCoords && (
                    <Polyline 
                        positions={[donorCoords, receiverCoords]} 
                        color="var(--primary)" 
                        weight={4} 
                        dashArray="10, 10" 
                        opacity={0.7}
                    />
                )}

                <MapResizer coords={allCoords} />
            </MapContainer>
        </div>
    );
}
