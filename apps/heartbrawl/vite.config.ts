import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { HOME, NAME } from './src/name.ts'

/** Folds the whole game into one HTML file that opens with a double click: no server, no internet. */
function oneFile(): Plugin {
  return {
    name: 'one-file',
    generateBundle: {
      // Last of all, because Vite is still finishing the code until then.
      order: 'post',
      handler(_options, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') return
        // A website asks for some files early. Here they are on the page already.
        let html = String(page.source).replace(/\s*<link rel="preload"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, name: string) => {
          delete bundle[name]
          return ''
        })
        for (const [name, file] of Object.entries(bundle)) {
          if (file === page) continue
          const path = name.replaceAll('.', '\\.')
          const [found, folded] = file.type === 'chunk'
            ? [`<script[^>]*${path}"></script>`, `<script type="module">${file.code.replaceAll('</script', '<\\/script')}</script>`]
            : name.endsWith('.css')
              ? [`<link[^>]*${path}">`, `<style>${String(file.source)}</style>`]
              : [`[^"]*${path}(?=")`, `data:image/svg+xml,${encodeURIComponent(String(file.source))}`]
          const place = new RegExp(found)
          if (!place.test(html)) throw new Error(`${name} is not on the page, so it cannot be folded in.`)
          html = html.replace(place, () => folded)
          delete bundle[name]
        }
        page.source = html
      },
    },
  }
}

// What the page's own head says. Link previews need the site's full address. A copy that runs anywhere else says nothing about it.
process.env.VITE_SITE ??= process.env.VERCEL ? HOME : ''
process.env.VITE_NAME = NAME

export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    plugins: [react(), single && oneFile()],
    // Relative paths, so the built game runs from any folder on any host.
    base: './',
    publicDir: !single && 'public',
    server: { host: true, port: 5173 },
    preview: { host: true, port: 4173 },
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: 20_000_000, rolldownOptions: { output: { codeSplitting: false } } }
      : {},
  }
})
