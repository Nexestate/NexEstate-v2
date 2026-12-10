import { useResolvedPropertyImage } from '../../hooks/useResolvedPropertyImages';
import { cn } from '../../lib/utils';

type Props = {
  imageRef?: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
};

export function PropertyCoverImage({ imageRef, alt = '', className, imgClassName }: Props) {
  const src = useResolvedPropertyImage(imageRef);
  if (!src) return null;
  return (
    <div className={className}>
      <img src={src} alt={alt} className={cn('h-full w-full object-cover', imgClassName)} loading="lazy" />
    </div>
  );
}