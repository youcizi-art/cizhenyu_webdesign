/**
 * 开源合规行业摄影素材索引库（借鉴 Hallmark photos.json 理念）：
 * - 全部精选自 Wikimedia Commons 开源可商用授权（CC0 / Public Domain / CC BY / CC BY-SA）；
 * - 严禁使用禁止 AI 工具自动挑选的商业图库站点；
 * - 使用时应套用 [data-wd-slot] 材质容器，并在页脚或图片说明处保留简短署名（credit）。
 */

export const OPEN_PHOTO_LIBRARY = [
  // 工业机械与精密制造
  {
    id: 'cnc-milling-spindle',
    title: 'Precision CNC Milling Spindle',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/CNC_milling_machine.jpg/1280px-CNC_milling_machine.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '16/10',
    tags: ['industrial-machinery', 'b2b', 'cnc', 'manufacturing', 'factory', 'metal', 'precision'],
  },
  {
    id: 'industrial-robot-arm',
    title: 'Automated Industrial Welding Robot Line',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/KUKA_Industrial_Robots_IR.jpg/1280px-KUKA_Industrial_Robots_IR.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '16/10',
    tags: ['industrial-machinery', 'auto-moto-parts', 'b2b', 'automation', 'robotics', 'factory'],
  },
  // 五金建材与建筑工程
  {
    id: 'architectural-steel-facade',
    title: 'Architectural Steel & Glass Structural Facade',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Glass_facade_architecture.jpg/1280px-Glass_facade_architecture.jpg',
    credit: 'Wikimedia Commons · CC0',
    license: 'CC0',
    aspect: '16/10',
    tags: ['hardware-building', 'b2b', 'architecture', 'steel', 'construction', 'building'],
  },
  {
    id: 'workshop-metal-tools',
    title: 'Precision Workshop Hardware & Steel Fasteners',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Workshop_tools_pegboard.jpg/1280px-Workshop_tools_pegboard.jpg',
    credit: 'Wikimedia Commons · CC BY 2.0',
    license: 'CC BY 2.0',
    aspect: '4/3',
    tags: ['hardware-building', 'industrial-machinery', 'tools', 'workshop', 'fasteners'],
  },
  // 服装纺织与工艺材质
  {
    id: 'textile-weaving-loom',
    title: 'Industrial Textile Weaving & Fabric Craft',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7d/Jacquard_loom_weaving.jpg/1280px-Jacquard_loom_weaving.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 4.0',
    license: 'CC BY-SA 4.0',
    aspect: '4/3',
    tags: ['apparel-textile', 'b2b', 'fashion', 'fabric', 'textile', 'weaving', 'craft'],
  },
  {
    id: 'tailor-atelier-fabric',
    title: 'Garment Atelier & Tailoring Pattern Table',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Tailor_workshop.jpg/1280px-Tailor_workshop.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '16/10',
    tags: ['apparel-textile', 'fashion', 'atelier', 'editorial', 'lookbook'],
  },
  // 家居园艺与空间美学
  {
    id: 'minimal-interior-wood',
    title: 'Minimalist Modern Living Interior & Timber Craft',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Modern_minimalist_living_room.jpg/1280px-Modern_minimalist_living_room.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 4.0',
    license: 'CC BY-SA 4.0',
    aspect: '16/10',
    tags: ['home-garden-gifts', 'b2b', 'furniture', 'interior', 'living', 'wood'],
  },
  {
    id: 'ceramic-stoneware-craft',
    title: 'Artisan Ceramic Tableware & Glaze Studio',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/29/Pottery_studio_ceramics.jpg/1280px-Pottery_studio_ceramics.jpg',
    credit: 'Wikimedia Commons · CC BY 2.0',
    license: 'CC BY 2.0',
    aspect: '4/3',
    tags: ['home-garden-gifts', 'packaging-printing', 'ceramic', 'craft', 'gifts'],
  },
  // 电子硬件与半导体
  {
    id: 'pcb-circuit-macro',
    title: 'High-Density PCB & Surface-Mount Electronic Assembly',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Arduino_uno_perspective_gray.jpg/1280px-Arduino_uno_perspective_gray.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 4.0',
    license: 'CC BY-SA 4.0',
    aspect: '16/10',
    tags: ['electronics-hardware', 'b2b', 'pcb', 'circuit', 'hardware', 'semiconductor', 'iot'],
  },
  {
    id: 'datacenter-server-aisle',
    title: 'Enterprise Infrastructure & Server Rack Corridor',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Server_room_corridor.jpg/1280px-Server_room_corridor.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '16/10',
    tags: ['electronics-hardware', 'b2b-saas-services', 'landing', 'server', 'cloud', 'tech'],
  },
  // 照明电气与光影
  {
    id: 'architectural-lighting-hall',
    title: 'Architectural Commercial Lighting & Spatial Contrast',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Architectural_lighting_interior.jpg/1280px-Architectural_lighting_interior.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 4.0',
    license: 'CC BY-SA 4.0',
    aspect: '16/10',
    tags: ['lighting-electrical', 'b2b', 'lighting', 'led', 'commercial', 'dark'],
  },
  // 医疗器械与生命科学
  {
    id: 'clinical-laboratory-clean',
    title: 'Cleanroom Laboratory & Diagnostic Instrumentation',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Modern_research_laboratory.jpg/1280px-Modern_research_laboratory.jpg',
    credit: 'Wikimedia Commons · Public Domain',
    license: 'Public Domain',
    aspect: '16/10',
    tags: ['medical-lifescience', 'b2b', 'lab', 'medical', 'cleanroom', 'science', 'healthcare'],
  },
  // 新能源、化工与可持续材料
  {
    id: 'solar-array-landscape',
    title: 'Utility-Scale Solar Photovoltaic Array',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/Photovoltaik_Dachanlage_Hannover_-_Schwarze_Heide_-_1_MW.jpg/1280px-Photovoltaik_Dachanlage_Hannover_-_Schwarze_Heide_-_1_MW.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '16/10',
    tags: ['chemical-energy', 'b2b', 'solar', 'energy', 'green', 'sustainability', 'eco'],
  },
  // 食品农业与自然溯源
  {
    id: 'organic-coffee-roastery',
    title: 'Specialty Coffee Roasting & Agricultural Origin',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Roasted_coffee_beans.jpg/1280px-Roasted_coffee_beans.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '4/3',
    tags: ['food-agri-pet', 'b2b', 'food', 'agriculture', 'organic', 'coffee', 'origin'],
  },
  // 企业服务、物流、新闻与内容站
  {
    id: 'global-container-logistics',
    title: 'Global Maritime Container Port & Supply Chain',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Port_of_Rotterdam_containers.jpg/1280px-Port_of_Rotterdam_containers.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 4.0',
    license: 'CC BY-SA 4.0',
    aspect: '16/10',
    tags: ['b2b-saas-services', 'b2b', 'logistics', 'shipping', 'supply-chain', 'trade'],
  },
  {
    id: 'editorial-library-study',
    title: 'Architectural Reading Room & Editorial Archive',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Bibliotheque_Sainte-Genevieve_reading_room.jpg/1280px-Bibliotheque_Sainte-Genevieve_reading_room.jpg',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    license: 'CC BY-SA 3.0',
    aspect: '16/10',
    tags: ['blog', 'news', 'qa', 'forum', 'editorial', 'knowledge', 'research', 'custom'],
  },
  {
    id: 'modern-workspace-desk',
    title: 'Minimalist Product Review & Studio Workspace',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Minimal_desk_setup.jpg/1280px-Minimal_desk_setup.jpg',
    credit: 'Wikimedia Commons · CC0',
    license: 'CC0',
    aspect: '16/10',
    tags: ['affiliate', 'landing', 'blog', 'workspace', 'product', 'review', 'saas', 'custom'],
  },
];

/**
 * 按行业、站点类型或关键词检索匹配的开源合规摄影建议（最多返回 limit 条）。
 * @param {{ industryId?: string, siteType?: string, query?: string, limit?: number, excludeIds?: string[] }} opts
 */
export function searchOpenPhotos({
  industryId = '',
  siteType = 'b2b',
  query = '',
  limit = 4,
  excludeIds = [],
} = {}) {
  const tokens = [industryId, siteType, ...String(query || '').toLowerCase().split(/[\s,，、/|]+/)]
    .map((s) => String(s || '').trim().toLowerCase())
    .filter(Boolean);
  const exclude = new Set(
    (Array.isArray(excludeIds) ? excludeIds : []).map((id) => String(id || '').trim()).filter(Boolean),
  );

  const scored = OPEN_PHOTO_LIBRARY.map((item) => {
    if (exclude.has(item.id)) return { item, score: -1 };
    let score = 0;
    const hay = `${item.id} ${item.title} ${item.tags.join(' ')}`.toLowerCase();
    for (const tk of tokens) {
      if (item.tags.includes(tk)) score += 5;
      else if (hay.includes(tk)) score += 2;
    }
    return { item, score };
  }).filter((s) => s.score >= 0);

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.filter((s) => s.score > 0).slice(0, limit).map((s) => s.item);
  if (picked.length > 0) return picked;

  const fallback = OPEN_PHOTO_LIBRARY.filter((p) => !exclude.has(p.id)).slice(
    0,
    Math.min(limit, 3),
  );
  return fallback.length ? fallback : OPEN_PHOTO_LIBRARY.slice(0, Math.min(limit, 3));
}

/**
 * Taste-style photo deal: pick a diverse set for the trade, avoid repeats, return deal meta.
 * Prefer this for first-build composition; agent should take the deal rather than re-shopping.
 */
export function dealOpenPhotos({
  industryId = '',
  siteType = 'b2b',
  query = '',
  limit = 4,
  excludeIds = [],
} = {}) {
  const photos = searchOpenPhotos({
    industryId,
    siteType,
    query,
    limit: Math.min(10, Math.max(1, Number(limit) || 4)),
    excludeIds,
  });
  return {
    deal: true,
    count: photos.length,
    photos,
    creditsLine: formatPhotoCreditsLine(photos),
    guidance:
      'Accept this photo deal for stand-in imagery. Prefer client photos when available. Place each credit once in a footer expandable line or WdVisualSlot credit — never invent local image paths; never pass stand-ins off as the client\'s own room/staff/product.',
  };
}

/** Single footer credit line from photos actually used. */
export function formatPhotoCreditsLine(photos = []) {
  const list = Array.isArray(photos) ? photos.filter(Boolean) : [];
  if (!list.length) return '';
  const parts = list.map((p) => {
    const title = String(p.title || p.id || 'Photo').trim();
    const credit = String(p.credit || p.license || 'open license').trim();
    return `${title} (${credit})`;
  });
  return `Photo credits: ${parts.join(' · ')}`;
}
