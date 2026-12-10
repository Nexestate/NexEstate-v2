import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { auctionPublishStatus } from '../../lib/auctionLiveBidding';
import { createAuction, fetchAuctionEligiblePropertyOptions } from '../../lib/services';
import { CreateAuctionModal, type AuctionFormValues } from '../property/CreateAuctionModal';
import { useQuickAdd } from '../../contexts/QuickAddContext';

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
};

export function AuctionQuickAddModal({ open, onClose, onCreated }: Props) {
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const [options, setOptions] = useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [dealType, setDealType] = useState<'sale' | 'rent'>('sale');

  useEffect(() => {
    if (!open || !user?.id) return;
    setLoading(true);
    void fetchAuctionEligiblePropertyOptions(user.id, dealType)
      .then(setOptions)
      .finally(() => setLoading(false));
  }, [open, user?.id, dealType]);

  const handleSubmit = async (values: AuctionFormValues) => {
    if (!user) throw new Error('not auth');
    await createAuction({
      title: values.title,
      description: values.description || null,
      start_price: Number(values.start_price),
      reserve_price: values.reserve_price ? Number(values.reserve_price) : null,
      min_increment: values.min_increment ? Number(values.min_increment) : null,
      starts_at: new Date(values.starts_at).toISOString(),
      ends_at: new Date(values.ends_at).toISOString(),
      property_id: values.property_id || null,
      creator_id: user.id,
      deal_type: values.deal_type ?? dealType,
      participation_terms: values.participation_terms?.trim() || null,
      status: auctionPublishStatus(values.publish),
    });
    onCreated?.();
    onClose();
  };

  return (
    <CreateAuctionModal
      open={open}
      onClose={onClose}
      loading={loading}
      propertyOptions={options}
      onAddMarketingProperty={() =>
        openQuickAdd('marketing_property', { freshMarketingWizard: true })
      }
      onDealTypeChange={setDealType}
      onSubmit={handleSubmit}
    />
  );
}