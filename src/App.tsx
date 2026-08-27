import { useState } from 'react';
import { Viewport } from './app/Viewport';

export function App() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <div style={{ width: 240, padding: 8 }}>
        <input type="file" accept="image/*" onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setImageUrl(URL.createObjectURL(f));
        }} />
      </div>
      <div style={{ flex: 1, position: 'relative' }}>
        <Viewport imageUrl={imageUrl} />
      </div>
    </div>
  );
}
