import React from 'react';
import { render, unmountComponentAtNode } from 'react-dom';
import { act } from 'react-dom/test-utils';

import Tree from '../index.tsx';
import { mockData } from './mockData';

// Vitest's jsdom window proxy cannot be passed as the MouseEvent constructor's
// view option. Assign it as the event's view so d3 can install its window listeners.
function mouseEvent(type, init) {
  const event = new MouseEvent(type, init);
  Object.defineProperty(event, 'view', { value: window });
  return event;
}

describe('Tree drag and zoom constraints', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    unmountComponentAtNode(container);
    container.remove();
  });

  function mountTree(props = {}) {
    act(() => {
      render(<Tree data={mockData} scaleExtent={{ min: 0.1, max: 10 }} {...props} />, container);
    });
    return container.querySelector('.rd3t-svg');
  }

  const drag = svg =>
    act(() => {
      svg.dispatchEvent(
        mouseEvent('mousedown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: 1,
        })
      );
      window.dispatchEvent(
        mouseEvent('mousemove', {
          bubbles: true,
          cancelable: true,
          buttons: 1,
          clientX: 100,
        })
      );
      window.dispatchEvent(
        mouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: 100 })
      );
    });

  const wheel = svg =>
    act(() => {
      svg.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -500 }));
    });

  it('does not retain a hidden pan offset from a disabled drag before wheel zoom', () => {
    const onUpdate = vi.fn();
    const svg = mountTree({ draggable: false, onUpdate });
    const g = svg.querySelector('.rd3t-g');
    const initialTransform = g.getAttribute('transform');
    onUpdate.mockClear();

    drag(svg);
    expect(g.getAttribute('transform')).toBe(initialTransform);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(svg.__zoom).toMatchObject({ x: 0, y: 0, k: 1 });

    wheel(svg);
    expect(svg.__zoom).toMatchObject({ x: 0, y: 0, k: 2 });
    expect(g.getAttribute('transform')).toBe('translate(0,0) scale(2)');
    expect(onUpdate).toHaveBeenLastCalledWith({ node: null, zoom: 2, translate: { x: 0, y: 0 } });
  });

  it('allows regular pan and wheel zoom while draggable', () => {
    const svg = mountTree({ draggable: true });
    drag(svg);
    expect(svg.__zoom).toMatchObject({ x: 100, y: 0, k: 1 });
    wheel(svg);
    expect(svg.__zoom).toMatchObject({ x: 200, y: 0, k: 2 });
  });

  it('does not zoom if zoomable is false', () => {
    const svg = mountTree({ draggable: false, zoomable: false });
    wheel(svg);
    expect(svg.__zoom).toMatchObject({ x: 0, y: 0, k: 1 });
  });

  it('does not accumulate a double-click zoom when dragging is disabled', async () => {
    const svg = mountTree({ draggable: false });
    act(() => {
      svg.dispatchEvent(mouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    // D3's default double-click transition lasts 250ms.
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(svg.__zoom).toMatchObject({ x: 0, y: 0, k: 1 });
    wheel(svg);
    expect(svg.__zoom).toMatchObject({ x: 0, y: 0, k: 2 });
  });
});
