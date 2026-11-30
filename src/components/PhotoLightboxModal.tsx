import React, { useState } from 'react';
import { Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { PinPhoto } from '../types/zihinex';

interface PhotoLightboxModalProps {
  photo: PinPhoto | null;
  onClose: () => void;
  onDeletePhoto?: (photoId: string) => void;
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({
  photo,
  onClose,
  onDeletePhoto,
}) => {
  const [scale, setScale] = useState(1);

  if (!photo) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-xs"
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b border-white/10 text-white text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <span className="font-medium">Fotoğraf Önizleme</span>
          <span className="text-white/60 font-mono">
            {photo.genislik}×{photo.yukseklik}px
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}
            className="p-1.5 rounded-[6px] bg-white/10 hover:bg-white/20 transition-colors"
            title="Uzaklaştır"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono w-12 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(3, s + 0.25))}
            className="p-1.5 rounded-[6px] bg-white/10 hover:bg-white/20 transition-colors"
            title="Yakınlaştır"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {onDeletePhoto && (
            <button
              type="button"
              onClick={() => {
                onDeletePhoto(photo.id);
                onClose();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#D44C47] hover:bg-[#b93c37] text-white font-medium ml-2"
              title="Fotoğrafı Sil"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Sil</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[6px] bg-white/10 hover:bg-white/20 ml-2"
            title="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Image Viewport */}
      <div
        className="flex-1 overflow-auto flex items-center justify-center p-6"
        onClick={onClose}
      >
        <img
          src={photo.veri_url}
          alt="Kayıt fotoğrafı"
          referrerPolicy="no-referrer"
          onClick={(e) => e.stopPropagation()}
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
          className="max-w-full max-h-full object-contain rounded-[6px] shadow-2xl transition-transform duration-150"
        />
      </div>
    </div>
  );
};
