import React, { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import { Button } from '@/src/components/ui/button';
import { Sliders, Download, Check, X, Scissors, Layers } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface ImageEditorProps {
  image: string;
  onSave: (editedImageUrl: string) => void;
  onCancel: () => void;
}

export function ImageEditor({ image, onSave, onCancel }: ImageEditorProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [filter, setFilter] = useState('none');

  const onCropComplete = useCallback((_croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const createImage = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.addEventListener('load', () => resolve(image));
      image.addEventListener('error', (error) => reject(error));
      image.setAttribute('crossOrigin', 'anonymous');
      image.src = url;
    });

  const getFilteredCanvas = (canvas: HTMLCanvasElement, filter: string) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    
    switch (filter) {
      case 'grayscale':
        ctx.filter = 'grayscale(100%)';
        break;
      case 'sepia':
        ctx.filter = 'sepia(100%)';
        break;
      case 'vibrant':
        ctx.filter = 'saturate(200%)';
        break;
      case 'invert':
        ctx.filter = 'invert(100%)';
        break;
      default:
        ctx.filter = 'none';
    }
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.filter = ctx.filter;
    tempCtx.drawImage(canvas, 0, 0);
    return tempCanvas;
  };

  const showCroppedImage = async () => {
    try {
      const img = await createImage(image);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx || !croppedAreaPixels) return;

      canvas.width = croppedAreaPixels.width;
      canvas.height = croppedAreaPixels.height;

      ctx.drawImage(
        img,
        croppedAreaPixels.x,
        croppedAreaPixels.y,
        croppedAreaPixels.width,
        croppedAreaPixels.height,
        0,
        0,
        croppedAreaPixels.width,
        croppedAreaPixels.height
      );

      const filteredCanvas = getFilteredCanvas(canvas, filter);
      const base64Image = filteredCanvas.toDataURL('image/jpeg');
      onSave(base64Image);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/95 z-[100] flex flex-col">
      <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-950">
        <div className="flex items-center gap-3">
          <Scissors className="text-orange-600 w-5 h-5" />
          <h2 className="font-bold tracking-tighter uppercase italic text-white">Edit Vision</h2>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel} className="text-zinc-400">
            <X className="w-4 h-4 mr-2" /> Cancel
          </Button>
          <Button size="sm" onClick={showCroppedImage} className="bg-orange-600 hover:bg-orange-500">
            <Check className="w-4 h-4 mr-2" /> Apply Changes
          </Button>
        </div>
      </div>

      <div className="flex-1 relative bg-zinc-900 overflow-hidden">
        <Cropper
          image={image}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={1}
          onCropChange={setCrop}
          onRotationChange={setRotation}
          onCropComplete={onCropComplete}
          onZoomChange={setZoom}
        />
      </div>

      <div className="p-6 bg-zinc-950 border-t border-zinc-800 space-y-6">
        <div className="flex flex-col gap-4 max-w-xl mx-auto">
          <div className="flex items-center gap-4">
             <span className="text-[10px] uppercase tracking-widest font-bold text-zinc-500 w-12">Zoom</span>
             <input
               type="range"
               value={zoom}
               min={1}
               max={3}
               step={0.1}
               aria-labelledby="Zoom"
               onChange={(e) => setZoom(Number(e.target.value))}
               className="flex-1 accent-orange-600"
             />
          </div>
          
          <div className="flex items-center gap-4">
             <span className="text-[10px] uppercase tracking-widest font-bold text-zinc-500 w-12">Rotate</span>
             <input
               type="range"
               value={rotation}
               min={0}
               max={360}
               step={1}
               aria-labelledby="Rotation"
               onChange={(e) => setRotation(Number(e.target.value))}
               className="flex-1 accent-orange-600"
             />
          </div>
        </div>

        <div className="flex justify-center gap-2 overflow-x-auto py-2">
          {['none', 'grayscale', 'sepia', 'vibrant', 'invert'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "px-4 py-2 rounded-lg text-[10px] uppercase tracking-widest font-bold border transition-all whitespace-nowrap",
                filter === f 
                  ? "bg-orange-600 border-orange-600 text-white" 
                  : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
