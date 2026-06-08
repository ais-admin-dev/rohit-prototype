'use client';

import { useEffect, useMemo, useState } from 'react';
import { normalizeName, stop } from './entityConfig';

function rowForLocation(wardrobe, location) {
  const name = normalizeName(location?.name || location?.location_name);
  const id = normalizeName(location?.id || location?.location_id);
  return (Array.isArray(wardrobe) ? wardrobe : []).find((row) => (
    (id && normalizeName(row?.location_id || row?.id) === id)
    || (name && normalizeName(row?.location_name || row?.name) === name)
  )) || null;
}

function outfitFor(row, characterName, characterId) {
  const name = normalizeName(characterName);
  const id = normalizeName(characterId);
  return (Array.isArray(row?.outfits) ? row.outfits : []).find((outfit) => (
    (id && normalizeName(outfit?.character_id || outfit?.id) === id)
    || (name && normalizeName(outfit?.character_name || outfit?.name) === name)
  )) || null;
}

function imagesFor(outfit) {
  const images = Array.isArray(outfit?.images) ? outfit.images : [];
  const primary = outfit?.image_url || outfit?.imageUrl || outfit?.url;
  if (!primary) return images;
  if (images.some((img) => img?.url === primary || img?.path === outfit?.image_path)) return images;
  return [{ url: primary, path: outfit?.image_path || '' }, ...images];
}

function keyFor(location, index) {
  return location?.id || location?.location_id || location?.name || location?.location_name || `location-${index}`;
}

export default function WardrobeLocationSlots({
  characterId,
  characterName,
  locations = [],
  wardrobe = [],
  onSaveWardrobe,
}) {
  const [drafts, setDrafts] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [status, setStatus] = useState('');

  const slots = useMemo(() => locations.map((location, index) => {
    const row = rowForLocation(wardrobe, location);
    const outfit = outfitFor(row, characterName, characterId);
    return { key: keyFor(location, index), location, outfit, images: imagesFor(outfit) };
  }), [characterId, characterName, locations, wardrobe]);

  const signature = slots.map((slot) => [
    slot.key,
    slot.outfit?.outfit_name || slot.outfit?.name || '',
    slot.outfit?.description || slot.outfit?.outfit_description || '',
    slot.images.map((img) => img?.path || img?.url || '').join(','),
  ].join(':')).join('|');

  useEffect(() => {
    const next = {};
    slots.forEach((slot) => {
      next[slot.key] = {
        outfitName: slot.outfit?.outfit_name || slot.outfit?.name || '',
        description: slot.outfit?.description || slot.outfit?.outfit_description || slot.outfit?.prompt || '',
      };
    });
    setDrafts(next);
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveSlot = async (slot, extra = {}) => {
    if (!characterName || !onSaveWardrobe) return;
    const draft = drafts[slot.key] || {};
    setBusyKey(slot.key);
    setStatus('');
    try {
      await onSaveWardrobe({
        characterId,
        characterName,
        locationId: slot.location?.id || slot.location?.location_id,
        locationName: slot.location?.name || slot.location?.location_name,
        outfitName: draft.outfitName,
        description: draft.description,
        ...extra,
      });
      setStatus('Wardrobe saved');
    } catch (error) {
      setStatus(error.message || 'Wardrobe save failed');
    } finally {
      setBusyKey('');
    }
  };

  const updateDraft = (key, patch) => {
    setDrafts((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...patch } }));
  };

  if (!locations.length) {
    return (
      <div className="wardrobe-slots wardrobe-slots--empty" onPointerDown={stop}>
        Generate locations first to create wardrobe slots.
      </div>
    );
  }

  return (
    <div className="wardrobe-slots" onPointerDown={stop}>
      <div className="wardrobe-slots__grid">
        {slots.map((slot) => {
          const draft = drafts[slot.key] || {};
          const busy = busyKey === slot.key;
          return (
            <section className="wardrobe-slot" key={slot.key}>
              <div className="wardrobe-slot__head">
                <span>{slot.location?.name || slot.location?.location_name || 'Location'}</span>
                <button type="button" disabled={busy} onClick={() => saveSlot(slot)}>Save</button>
              </div>
              <div className="wardrobe-slot__body">
                <label className={`wardrobe-slot__drop${slot.images.length ? ' has-images' : ''}`}>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={busy}
                    onChange={(event) => { saveSlot(slot, { files: [...(event.target.files || [])] }); event.target.value = ''; }}
                  />
                  {slot.images.length ? (
                    <span className="wardrobe-slot__thumbs">
                      {slot.images.slice(0, 8).map((image, index) => (
                        <span className="wardrobe-slot__thumb" key={image.path || image.url || index}>
                          <img src={image.url} alt="" />
                          {image.path && (
                            <button
                              aria-label="Remove wardrobe image"
                              disabled={busy}
                              onClick={(event) => { event.preventDefault(); saveSlot(slot, { removePath: image.path }); }}
                              type="button"
                            >
                              x
                            </button>
                          )}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span>{busy ? 'Saving...' : 'Drop / browse outfits'}</span>
                  )}
                </label>
                <input
                  className="wardrobe-slot__input"
                  value={draft.outfitName || ''}
                  placeholder="Outfit name"
                  onChange={(event) => updateDraft(slot.key, { outfitName: event.target.value })}
                  onBlur={() => saveSlot(slot)}
                />
                <textarea
                  className="wardrobe-slot__textarea"
                  value={draft.description || ''}
                  placeholder="Outfit notes"
                  onChange={(event) => updateDraft(slot.key, { description: event.target.value })}
                  onBlur={() => saveSlot(slot)}
                />
              </div>
            </section>
          );
        })}
      </div>
      {status && <div className="wardrobe-slots__status">{status}</div>}
    </div>
  );
}
