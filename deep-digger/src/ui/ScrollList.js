// ScrollList.js – A list you can scroll with the mouse wheel or a finger.
// Everything outside the visible area is cut off (mask).
//
// Usage (in a scene):
//   const list = new ScrollList(scene, parentContainer, x, y, width, height);
//   list.container.add(...rows...);   // coordinates: (0,0) = top center
//   list.setContentHeight(rows * 80);
//   in onClick:  if (!list.clickAllowed(pointer)) return;
//   list.destroy();   // when rebuilding

import { tapSlop } from './helpers.js';

// The mask only HIDES rows outside the list – their buttons would still take clicks and cover
// e.g. the X above the list. So only rows whose center is visible are clickable.
export function limitClicks(container, scroll, height) {
  for (const child of container.list) {
    if (child.input) child.input.enabled = child.y >= scroll && child.y <= scroll + height;
  }
}

export class ScrollList {
  constructor(scene, parent, x, y, width, height) {
    this.scene = scene;
    this.parent = parent;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.scroll = 0;
    this.contentHeight = 0;
    this.dragStartY = null;
    this.dragMoved = false;

    this.container = scene.add.container(x, y);
    parent.add(this.container);
    this.maskShape = scene.make.graphics({ add: false });
    this.container.setMask(this.maskShape.createGeometryMask());

    // Scrollbar on the right
    this.track = scene.add.rectangle(x + width / 2 - 6, y, 8, height, 0xd8c29a).setOrigin(0.5, 0).setVisible(false);
    this.thumb = scene.add.rectangle(x + width / 2 - 6, y, 8, 40, 0x9a6ad6).setOrigin(0.5, 0).setVisible(false);
    parent.add([this.track, this.thumb]);

    this.onWheel = (pointer, objects, dx, dy) => {
      if (this.contains(pointer)) this.scrollBy(dy * 0.6);
    };
    this.onDown = (pointer) => {
      this.dragStartY = this.contains(pointer) ? pointer.worldY : null;
      this.dragMoved = false;
    };
    this.onMove = (pointer) => {
      if (this.dragStartY === null || !pointer.isDown) return;
      const delta = this.dragStartY - pointer.worldY;
      if (Math.abs(delta) > tapSlop(this.scene)) this.dragMoved = true;
      if (this.dragMoved) {
        this.scrollBy(delta / this.worldScale());
        this.dragStartY = pointer.worldY;
      }
    };
    this.onUp = () => (this.dragStartY = null);
    this.onUpdate = () => this.updateMask();
    scene.input.on('wheel', this.onWheel);
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointerup', this.onUp);
    scene.events.on('update', this.onUpdate);
    this.updateMask();
  }

  setContentHeight(height) {
    this.contentHeight = height;
    // Always visible (CrazyGames): when everything fits, the thumb fills the whole track
    this.track.setVisible(true);
    this.thumb.setVisible(true);
    this.thumb.height = Math.min(this.height, Math.max(40, (this.height * this.height) / Math.max(1, height)));
    this.scrollBy(0);
  }

  // Set the scroll position (e.g. restore it after a rebuild)
  setScroll(value) {
    this.scroll = value;
    this.scrollBy(0);
  }

  scrollBy(delta) {
    const maxScroll = Math.max(0, this.contentHeight - this.height);
    this.scroll = Phaser.Math.Clamp(this.scroll + delta, 0, maxScroll);
    this.container.y = this.y - this.scroll;
    const free = this.height - this.thumb.height;
    this.thumb.y = this.y + (maxScroll > 0 ? (this.scroll / maxScroll) * free : 0);
    limitClicks(this.container, this.scroll, this.height);
  }

  worldScale() {
    return this.parent.getWorldTransformMatrix().scaleX;
  }

  // Visible area in screen coordinates
  viewRect() {
    const matrix = this.parent.getWorldTransformMatrix();
    const scale = matrix.scaleX;
    return new Phaser.Geom.Rectangle(
      matrix.tx + (this.x - this.width / 2) * scale,
      matrix.ty + this.y * scale,
      this.width * scale,
      this.height * scale
    );
  }

  contains(pointer) {
    return this.container.active && this.viewRect().contains(pointer.worldX, pointer.worldY);
  }

  // Button in the list pressed: only counts if visible and not scrolled
  clickAllowed(pointer) {
    if (!pointer || pointer.x === undefined) return true;
    return !this.dragMoved && this.contains(pointer);
  }

  updateMask() {
    if (!this.container.active) return;
    const rect = this.viewRect();
    this.maskShape.clear();
    this.maskShape.fillStyle(0xffffff, 1);
    this.maskShape.fillRect(rect.x, rect.y, rect.width, rect.height);
  }

  destroy() {
    const input = this.scene.input;
    input.off('wheel', this.onWheel);
    input.off('pointerdown', this.onDown);
    input.off('pointermove', this.onMove);
    input.off('pointerup', this.onUp);
    this.scene.events.off('update', this.onUpdate);
    this.container.destroy();
    this.track.destroy();
    this.thumb.destroy();
    this.maskShape.destroy();
  }
}
