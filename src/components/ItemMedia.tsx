import { useEffect, useState } from 'react';
import {
  Briefcase,
  FileText,
  Glasses,
  Laptop,
  Wallet,
  Watch,
} from 'lucide-react';
import { ItemCategory } from '../types/findora';

interface ItemMediaProps {
  imageUrl?: string;
  itemName: string;
  category: ItemCategory;
  className?: string;
  hoverZoom?: boolean;
}

const CATEGORY_ICON_MAP: Record<ItemCategory, typeof Laptop> = {
  Electronics: Laptop,
  Bags: Briefcase,
  Wallets: Wallet,
  Watches: Watch,
  Documents: FileText,
  Accessories: Glasses,
};

export function ItemMedia({
  imageUrl,
  itemName,
  category,
  className = '',
  hoverZoom = false,
}: ItemMediaProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const Icon = CATEGORY_ICON_MAP[category] || Briefcase;

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F3EFE6] ${className}`}>
        <img
          src={imageUrl}
          alt={itemName}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover ${
            hoverZoom
              ? 'transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]'
              : ''
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#F3EFE6] via-[#FAF9F6] to-[#DCE9DF]/60 flex flex-col items-center justify-center p-4 text-center ${className}`}
      aria-label={`${category} illustration for ${itemName}`}
    >
      <div className="w-11 h-11 rounded-lg bg-white border border-[#E5DFD2] flex items-center justify-center text-[#173D32] mb-2">
        <Icon className="w-5 h-5" />
      </div>
      <span className="text-xs font-medium text-[#555E59] line-clamp-1 max-w-[90%]">
        {category}
      </span>
    </div>
  );
}
