import React from 'react';
import { MapPin } from 'lucide-react';
import SectionCard from './SectionCard';
import { inputCls, labelCls } from './clinicConfigUtils';

const LocationSection = ({
  formData,
  setFormData,
  isDirty,
  isSaving,
  canEdit,
  onSave,
  onDiscard,
}) => (
  <SectionCard
    id="clinic-location"
    icon={MapPin}
    title="Location & Address"
    description="Physical address shown on printed prescriptions, receipts, and patient portals."
    isDirty={isDirty}
    isSaving={isSaving}
    canEdit={canEdit}
    onSave={onSave}
    onDiscard={onDiscard}
  >
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="sm:col-span-2 lg:col-span-4">
        <label className={labelCls}>Full Street Address</label>
        <input
          type="text"
          value={formData.address}
          disabled={!canEdit}
          onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
          placeholder="Building, Street, Landmark"
          className={inputCls}
        />
      </div>

      <div>
        <label className={labelCls}>City</label>
        <input
          type="text"
          value={formData.city}
          disabled={!canEdit}
          onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
          placeholder="e.g. Pune"
          className={inputCls}
        />
      </div>

      <div>
        <label className={labelCls}>State</label>
        <input
          type="text"
          value={formData.state}
          disabled={!canEdit}
          onChange={(e) => setFormData((prev) => ({ ...prev, state: e.target.value }))}
          placeholder="e.g. Maharashtra"
          className={inputCls}
        />
      </div>

      <div>
        <label className={labelCls}>PIN Code</label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={10}
          value={formData.pincode}
          disabled={!canEdit}
          onChange={(e) =>
            setFormData((prev) => ({
              ...prev,
              pincode: e.target.value.replace(/[^\d]/g, '').slice(0, 10),
            }))
          }
          placeholder="e.g. 411001"
          className={inputCls}
        />
      </div>

      <div>
        <label className={labelCls}>Country</label>
        <input
          type="text"
          value={formData.country}
          disabled={!canEdit}
          onChange={(e) => setFormData((prev) => ({ ...prev, country: e.target.value }))}
          placeholder="India"
          className={inputCls}
        />
      </div>
    </div>
  </SectionCard>
);

export default LocationSection;
