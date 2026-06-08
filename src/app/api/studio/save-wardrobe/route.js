import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

function isAuthorized(req) {
  const expected = process.env.STUDIO_BACKEND_SHARED_SECRET;
  if (!expected) return true;
  return req.headers.get("x-studio-backend-key") === expected;
}

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function lookup(value) {
  return clean(value).toLowerCase();
}

function sanitize(value, fallback = "item") {
  return String(value || fallback)
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80) || fallback;
}

function findByName(items, name, id) {
  const needle = lookup(name);
  const idNeedle = lookup(id);
  return (Array.isArray(items) ? items : []).find((item) => (
    (idNeedle && lookup(item?.id || item?.location_id || item?.character_id) === idNeedle)
    || (needle && lookup(item?.name || item?.location_name || item?.character_name) === needle)
  )) || null;
}

function imageList(outfit) {
  const images = Array.isArray(outfit?.images) ? outfit.images : [];
  const primary = outfit?.image_url || outfit?.imageUrl || outfit?.url;
  if (!primary) return images;
  const alreadyIncluded = images.some((image) => image?.url === primary || image?.path === outfit?.image_path);
  return alreadyIncluded ? images : [{ url: primary, path: outfit?.image_path || "", kind: "wardrobe" }, ...images];
}

function matchesIdentifier(current, expected) {
  const left = lookup(current);
  const right = lookup(expected);
  return Boolean(left && right && left === right);
}

export async function POST(req) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized backend bridge request." }, { status: 401 });
  }

  let formData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const projectId = clean(formData.get("projectId"));
  const characterName = clean(formData.get("characterName"));
  const locationName = clean(formData.get("locationName"));
  const characterId = clean(formData.get("characterId"));
  const locationId = clean(formData.get("locationId"));
  const outfitName = clean(formData.get("outfitName"));
  const description = formData.get("description");
  const removePath = clean(formData.get("removePath"));
  const files = formData.getAll("files").filter((file) => file && typeof file.arrayBuffer === "function");

  if (!projectId) return NextResponse.json({ error: "Missing projectId." }, { status: 400 });
  if (!characterName) return NextResponse.json({ error: "Choose a character first." }, { status: 400 });
  if (!locationName) return NextResponse.json({ error: "Choose a location first." }, { status: 400 });

  try {
    const supabase = createAdminClient();
    const { data: project, error: fetchError } = await supabase
      .from("projects")
      .select("project_state")
      .eq("id", projectId)
      .single();

    if (fetchError || !project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const projectState = project.project_state || {};
    const matchedCharacter = findByName(projectState.characters, characterName, characterId);
    const matchedLocation = findByName(projectState.locations, locationName, locationId);
    const safeCharacterName = clean(matchedCharacter?.name || characterName);
    const safeLocationName = clean(matchedLocation?.name || locationName);

    const uploaded = [];
    for (const file of files) {
      if (Number(file.size) > MAX_IMAGE_BYTES) continue;
      const path = `${projectId}/wardrobe/${sanitize(safeLocationName)}/${sanitize(safeCharacterName)}/${Date.now()}-${sanitize(file.name, "image")}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const { error: uploadError } = await supabase.storage
        .from("assets")
        .upload(path, buffer, { contentType: file.type || "image/png", upsert: false });
      if (uploadError) continue;
      const { data: { publicUrl } } = supabase.storage.from("assets").getPublicUrl(path);
      uploaded.push({
        url: publicUrl,
        path,
        kind: "wardrobe",
        label: `${safeCharacterName} @ ${safeLocationName}`,
        uploaded_at: new Date().toISOString(),
      });
    }

    const wardrobe = Array.isArray(projectState.wardrobe) ? [...projectState.wardrobe] : [];
    let locationIndex = wardrobe.findIndex((entry) => (
      matchesIdentifier(entry?.location_id || entry?.id, matchedLocation?.id || locationId)
      || matchesIdentifier(entry?.location_name || entry?.name, safeLocationName)
    ));
    if (locationIndex === -1) {
      wardrobe.push({
        location_id: matchedLocation?.id || locationId || sanitize(safeLocationName),
        location_name: safeLocationName,
        outfits: [],
      });
      locationIndex = wardrobe.length - 1;
    }

    const locationRow = { ...wardrobe[locationIndex] };
    const outfits = Array.isArray(locationRow.outfits) ? [...locationRow.outfits] : [];
    const outfitNeedle = lookup(outfitName);
    let outfitIndex = outfits.findIndex((outfit) => (
      matchesIdentifier(outfit?.character_id || outfit?.id, matchedCharacter?.id || characterId)
      || matchesIdentifier(outfit?.character_name || outfit?.name, safeCharacterName)
    ) && (!outfitNeedle || lookup(outfit?.outfit_name || outfit?.name) === outfitNeedle));

    if (outfitIndex === -1) {
      outfits.push({
        character_id: matchedCharacter?.id || characterId || sanitize(safeCharacterName),
        character_name: safeCharacterName,
        outfit_name: outfitName,
        description: "",
        present: true,
        locked: true,
        images: [],
      });
      outfitIndex = outfits.length - 1;
    }

    const outfit = { ...outfits[outfitIndex] };
    const images = imageList(outfit).filter((image) => image?.path !== removePath);
    if (description != null) outfit.description = String(description);
    if (outfitName) outfit.outfit_name = outfitName;
    outfit.character_id = matchedCharacter?.id || characterId || outfit.character_id;
    outfit.character_name = safeCharacterName;
    outfit.images = [...images, ...uploaded];
    outfit.image_url = outfit.images[0]?.url || "";
    outfit.image_path = outfit.images[0]?.path || "";
    outfit.has_image_reference = Boolean(outfit.image_url);
    outfit.updated_at = new Date().toISOString();
    outfits[outfitIndex] = outfit;

    if (removePath) {
      try {
        await supabase.storage.from("assets").remove([removePath]);
      } catch (cleanupError) {
        console.warn("[studio/save-wardrobe] storage cleanup failed:", cleanupError?.message);
      }
    }

    locationRow.location_id = matchedLocation?.id || locationId || locationRow.location_id;
    locationRow.location_name = safeLocationName;
    locationRow.outfits = outfits;
    locationRow.updated_at = new Date().toISOString();
    wardrobe[locationIndex] = locationRow;

    const newState = {
      ...projectState,
      wardrobe,
      current_step: Math.max(Number(projectState.current_step) || 0, 6),
    };

    const { error: updateError } = await supabase
      .from("projects")
      .update({ project_state: newState })
      .eq("id", projectId);

    if (updateError) throw updateError;

    return NextResponse.json({ success: true, projectId, wardrobe, outfit });
  } catch (error) {
    console.error("[studio/save-wardrobe] failed:", error);
    return NextResponse.json({ error: error.message || "Failed to save wardrobe." }, { status: 500 });
  }
}
