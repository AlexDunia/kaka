from pathlib import Path
p=Path('src/components/EventSharing.vue')
s=p.read_text(encoding='utf-8')
start=s.rfind('  <dialog',0,s.index('    ref="poster"'))
end=s.index('</template>\n<style scoped>', start)
s=s[:start]+'''  <dialog
    ref="poster"
    class="ep-dialog event-poster-editor"
    aria-labelledby="event-poster-heading"
    @cancel.prevent="closePoster"
    @click="$event.target === poster && closePoster()"
  >
    <button class="ep-dialog-close ep-icon-button" aria-label="Close QR code" :disabled="posterExporting" @click="closePoster">
      <XMarkIcon />
    </button>
    <div class="ep-dialog-content">
      <header class="event-export-heading">
        <h2 id="event-poster-heading">Your event, ready to share</h2>
        <p>Save your QR code, or place it anywhere on your flyer.</p>
      </header>
      <fieldset class="event-export-options" :disabled="posterExporting">
        <legend>What would you like to save?</legend>
        <label class="event-export-choice">
          <input v-model="exportMode" type="radio" value="qr" @change="renderPoster" />
          <span class="event-choice-art" aria-hidden="true"><QrcodeVue :value="url" :size="48" render-as="svg" :margin="4" /></span>
          <span><strong>QR code only</strong><small>A clear QR code, ready to use.</small></span>
          <span class="event-choice-check" aria-hidden="true">✓</span>
        </label>
        <label class="event-export-choice">
          <input v-model="exportMode" type="radio" value="flyer" @change="renderPoster" />
          <span class="event-choice-art event-choice-flyer" aria-hidden="true">
            <img v-if="cover" :src="cover" alt="" /><QrcodeVue :value="url" :size="25" render-as="svg" :margin="4" />
          </span>
          <span><strong>Flyer with QR code</strong><small>Move the code to a clear spot.</small></span>
          <span class="event-choice-check" aria-hidden="true">✓</span>
        </label>
      </fieldset>
      <div class="event-export-workspace" :class="{ 'is-qr-only': exportMode === 'qr' }">
        <aside v-if="exportMode === 'flyer'" class="event-export-controls">
          <div class="event-drag-guide">
            <svg viewBox="0 0 144 92" aria-hidden="true" fill="none">
              <rect x="12" y="6" width="72" height="80" rx="6" fill="white" stroke="currentColor" opacity=".4" />
              <path d="M24 21h42M24 29h30" stroke="currentColor" stroke-linecap="round" opacity=".35" />
              <rect x="25" y="48" width="24" height="24" rx="2" stroke="currentColor" stroke-dasharray="3 3" opacity=".4" />
              <path d="M53 61c31 0 27-26 43-26" stroke="currentColor" stroke-dasharray="3 4" />
              <rect x="95" y="22" width="32" height="32" rx="4" fill="white" stroke="currentColor" />
              <path d="M102 29h7v7h-7zM114 29h6v7h-6zM102 41h7v6h-7zM114 41h3v3h4v4h-7z" fill="currentColor" />
              <path d="m126 58 8 8-5 1-2 5-5-14z" fill="currentColor" />
            </svg>
            <strong>Hold. Drag. Place.</strong>
            <p id="event-qr-help">Hold the QR code and drag it anywhere on your flyer. Keep your headings and event details clear.</p>
          </div>
          <label class="event-size-control" for="event-qr-size">
            <span>QR code size <output for="event-qr-size">{{ Math.round(qrSize * 100) }}%</output></span>
            <input id="event-qr-size" v-model.number="qrSize" type="range" min="0.1" max="0.4" step="0.01" :disabled="posterExporting || dragging" />
            <small><span>Smaller</span><span>Larger</span></small>
          </label>
          <p class="event-keyboard-help">You can also select the QR code and use your arrow keys. Hold Shift to move it further.</p>
        </aside>
        <div class="event-export-stage">
          <div v-if="exportMode === 'qr'" class="event-qr-only-preview">
            <QrcodeVue :value="url" :size="280" level="M" render-as="svg" :margin="4" />
            <p>Scan to open your event page.</p>
          </div>
          <div v-else-if="flyerImage" ref="preview" class="event-export-preview">
            <img :src="flyerImage.src" :width="layout.width" :height="layout.height" :alt="`${title} flyer`" draggable="false" />
            <button type="button" class="event-qr-move" :class="{ dragging }" :style="positionStyle" :disabled="posterExporting"
              aria-label="Move QR code" aria-describedby="event-qr-help" @pointerdown="startDrag" @pointermove="moveDrag"
              @pointerup="finishDrag" @pointercancel="finishDrag" @lostpointercapture="finishDrag" @keydown="moveWithKeys">
              <QrcodeVue :value="url" :size="256" level="M" render-as="svg" :margin="4" />
            </button>
          </div>
          <p v-else-if="posterLoading" role="status">Opening your flyer...</p>
        </div>
      </div>
      <div ref="qr" hidden><QrcodeVue :value="url" :size="qrBitmapSize" level="M" render-as="canvas" :margin="4" /></div>
      <canvas ref="canvas" hidden />
      <span class="event-position-label" role="status">{{ positionStatus }}</span>
      <p v-if="posterMessage" class="event-export-message" role="status">{{ posterMessage }}</p>
      <button v-if="exportMode === 'flyer' && !posterLoading && !flyerImage" class="ep-secondary" @click="renderPoster">Try again</button>
      <footer class="event-export-footer">
        <p>{{ exportMode === 'qr' ? 'High-quality PNG · 1,200 × 1,200 pixels' : layout ? `PNG · ${layout.width} × ${layout.height} pixels · Original flyer size` : 'Your flyer keeps its original size.' }}</p>
        <div class="event-export-actions">
          <button class="ep-secondary" :disabled="posterExporting || !posterReady" @click="printPoster">Print</button>
          <button class="ep-primary" :disabled="posterExporting || !posterReady || dragging" @click="savePoster" :aria-busy="posterExporting">
            {{ posterExporting ? 'Preparing image...' : exportMode === 'qr' ? 'Save QR code' : 'Save flyer with QR code' }}
          </button>
        </div>
      </footer>
    </div>
  </dialog>
'''+s[end:]
start=s.index('.event-export-options {')
s=s[:start]+''' .event-poster-editor.ep-dialog {
  width: min(960px, 94vw);
  max-height: 92dvh;
}
.event-poster-editor .ep-dialog-content { padding: 32px; }
.event-export-heading { padding-right: 36px; }
.event-poster-editor .event-export-heading h2 { font-size: clamp(24px, 3vw, 30px); line-height: 1.2; margin: 0 0 12px; }
.event-export-heading p { margin: 0; }
.event-export-options { border: 0; padding: 0; margin: 24px 0; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.event-export-options legend { font-size: var(--ds-size-small); font-weight: 600; margin-bottom: 12px; }
.event-poster-editor .event-export-options .event-export-choice {
  position: relative; display: flex; align-items: center; gap: 12px; padding: 16px; margin: 0;
  border: 1px solid var(--ds-color-border); border-radius: var(--ds-radius-card); cursor: pointer; text-align: left;
}
.event-export-choice:has(input:checked) { border-color: var(--ds-color-brand) !important; background: color-mix(in srgb, var(--ds-color-brand) 4%, white); }
.event-export-choice:has(input:focus-visible) { outline: 2px solid var(--ds-color-brand); outline-offset: 3px; }
.event-export-choice strong { display: block; font-size: var(--ds-size-body); }
.event-export-choice small { display: block; font-size: var(--ds-size-small); font-weight: 400; margin-top: 4px; color: var(--ds-color-text-secondary); }
.event-poster-editor .event-export-options input[type='radio'] { position: absolute; opacity: 0; width: 1px; height: 1px; padding: 0; margin: 0; }
.event-choice-check { margin-left: auto; color: var(--ds-color-brand); visibility: hidden; }
.event-export-choice:has(input:checked) .event-choice-check { visibility: visible; }
.event-choice-art { display: grid; place-items: center; flex: none; width: 54px; height: 62px; border-radius: 4px; background: white; overflow: hidden; }
.event-choice-flyer { position: relative; background: var(--ds-color-surface-subtle); }
.event-choice-flyer img { width: 100%; height: 100%; object-fit: cover; }
.event-choice-flyer svg { position: absolute; right: 4px; bottom: 4px; }
.event-export-workspace { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 24px; align-items: start; }
.event-export-workspace.is-qr-only { grid-template-columns: 1fr; }
.event-export-controls { display: grid; gap: 24px; }
.event-drag-guide { padding: 16px; border: 1px solid var(--ds-color-border); border-radius: var(--ds-radius-card); background: var(--ds-color-surface-subtle); }
.event-drag-guide svg { display: block; width: 144px; max-width: 100%; height: 92px; margin: 0 auto 12px; color: var(--ds-color-brand); }
.event-drag-guide strong { font-size: var(--ds-size-body); }
.event-drag-guide p, .event-keyboard-help { font-size: var(--ds-size-small); color: var(--ds-color-text-secondary); margin: 8px 0 0; }
.event-size-control > span { display: flex; justify-content: space-between; gap: 12px; }
.event-poster-editor .event-size-control input[type='range'] { width: 100%; min-height: 32px; height: 32px; padding: 0; margin: 8px 0 0; border: 0; accent-color: var(--ds-color-brand); box-shadow: none; cursor: pointer; }
.event-size-control small { display: flex; justify-content: space-between; color: var(--ds-color-text-secondary); font-weight: 400; }
.event-export-stage { min-width: 0; min-height: 240px; padding: 20px; border: 1px solid var(--ds-color-border); border-radius: var(--ds-radius-card); background: var(--ds-color-surface-subtle); display: grid; place-items: center; }
.event-export-preview { position: relative; width: 100%; max-width: 560px; line-height: 0; }
.event-export-preview > img { display: block; width: 100%; height: auto; user-select: none; }
.event-qr-only-preview { display: grid; justify-items: center; gap: 12px; padding: 12px; }
.event-qr-only-preview > svg { display: block; width: min(280px, 100%); height: auto; background: white; }
.event-qr-only-preview p { margin: 0; font-size: var(--ds-size-small); }
.event-poster-editor .event-qr-move {
  position: absolute; display: block; min-height: 0; min-width: 0; padding: 0; margin: 0; border: 0; border-radius: 0;
  background: white; cursor: grab; touch-action: none; user-select: none; box-shadow: 0 0 0 2px var(--ds-color-brand), 0 0 0 4px white;
  transition: none; transform: none;
}
.event-qr-move.dragging { cursor: grabbing; }
.event-qr-move:focus-visible { outline: 3px solid var(--ds-color-brand); outline-offset: 5px; }
.event-qr-move > svg { display: block; width: 100%; height: 100%; pointer-events: none; }
.event-export-footer { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--ds-color-border); }
.event-export-footer > p { margin: 0; font-size: var(--ds-size-small); color: var(--ds-color-text-secondary); }
.event-export-actions { display: flex; flex-wrap: wrap; gap: 12px; flex: none; }
.event-export-message { margin-top: 16px; font-size: var(--ds-size-small); }
.event-position-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 680px) {
  .event-poster-editor .ep-dialog-content { padding: 24px 20px; }
  .event-export-options { grid-template-columns: 1fr; }
  .event-export-workspace { grid-template-columns: 1fr; gap: 16px; }
  .event-drag-guide { display: grid; grid-template-columns: 80px 1fr; gap: 0 12px; align-items: center; }
  .event-drag-guide svg { grid-row: span 2; width: 80px; height: 64px; margin: 0; }
  .event-drag-guide p { margin-top: 4px; }
  .event-export-controls { gap: 16px; }
  .event-keyboard-help { display: none; }
  .event-export-stage { padding: 12px; }
  .event-export-footer { align-items: stretch; flex-direction: column; }
  .event-export-actions > button { flex: 1; }
}
</style>
'''
p.write_text(s,encoding='utf-8')
