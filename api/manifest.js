export default async function handler(req, res) {
  let systemName = 'อ่านคล่อง'
  let shortName = 'อ่านคล่อง'
  let description = 'ระบบนิเทศและประเมินการอ่านสำหรับการใช้งานภาคสนาม'

  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY

  if (supabaseUrl && supabaseKey) {
    try {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/app_settings?id=eq.default&select=system_name,pwa_short_name,footer_text`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        },
      )
      if (response.ok) {
        const rows = await response.json()
        const row = Array.isArray(rows) ? rows[0] : null
        if (row?.system_name) systemName = row.system_name
        if (row?.pwa_short_name) shortName = row.pwa_short_name
        else if (row?.system_name) shortName = row.system_name
        if (row?.footer_text) description = row.footer_text
      }
    } catch {
      // Fallback to default values if Supabase is temporarily unreachable
    }
  }

  const manifest = {
    name: systemName,
    short_name: shortName,
    description,
    lang: 'th',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#fffaf0',
    theme_color: '#7d4418',
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
  res.status(200).send(JSON.stringify(manifest))
}
