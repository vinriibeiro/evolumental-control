import { describe, expect, it } from 'vitest'
import { parseImageOcclusionNote } from '@/lib/flashcardAdvanced'
import { sanitizeSafeImageSrc, sanitizeSafeUrl } from '@/lib/notebookMarkdown'

describe('VLM Knowledge — auditoria de segurança', () => {
  it('bloqueia protocolos perigosos e payloads XSS em URLs, imagens e oclusão', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:fetch("//evil.test")',
      'vbscript:msgbox(1)',
      'data:text/html,<script>alert(1)</script>',
      'data:image/svg+xml,<svg onload=alert(1)>',
    ]) {
      expect(sanitizeSafeUrl(bad)).toBeNull()
      expect(sanitizeSafeImageSrc(bad)).toBeNull()
    }

    // Oclusão com data:image/svg+xml é rejeitada
    const svgPayload = '<!--VLM_OCCLUSION_V1:{"v":1,"kind":"image_occlusion","src":"data:image/svg+xml;base64,PHN2Zz4=","rects":[{"id":"1","x":1,"y":1,"w":10,"h":10}]}-->'
    expect(parseImageOcclusionNote(svgPayload).occlusion).toBeNull()
  })

})
