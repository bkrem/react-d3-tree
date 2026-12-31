import React from 'react';
import { hydrate, render, unmountComponentAtNode } from 'react-dom';
import { renderToString } from 'react-dom/server';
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

describe('Tree hydration', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    unmountComponentAtNode(container);
    container.remove();
  });

  const wheel = target =>
    act(() => {
      target.dispatchEvent(
        new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -500 })
      );
    });

  const drag = target =>
    act(() => {
      target.dispatchEvent(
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

  it('binds zoom and pan to the server-rendered SVG after hydration', () => {
    const onUpdate = vi.fn();
    const element = (
      <Tree data={mockData} onUpdate={onUpdate} scaleExtent={{ min: 0.1, max: 10 }} />
    );

    container.innerHTML = renderToString(element);
    const serverSvg = container.querySelector('.rd3t-svg');
    act(() => {
      hydrate(element, container);
    });

    expect(container.querySelector('.rd3t-svg')).toBe(serverSvg);
    onUpdate.mockClear();
    drag(serverSvg);
    expect(serverSvg.__zoom).toMatchObject({ x: 100, y: 0, k: 1 });
    expect(onUpdate).toHaveBeenLastCalledWith({ node: null, zoom: 1, translate: { x: 100, y: 0 } });

    wheel(serverSvg);
    expect(serverSvg.__zoom).toMatchObject({ x: 200, y: 0, k: 2 });
    expect(onUpdate).toHaveBeenLastCalledWith({ node: null, zoom: 2, translate: { x: 200, y: 0 } });
  });

  it('keeps separate hydrated trees isolated and honors interactive node filtering', () => {
    const onFirstUpdate = vi.fn();
    const onSecondUpdate = vi.fn();
    const element = (
      <div>
        <Tree
          data={mockData}
          onUpdate={onFirstUpdate}
          hasInteractiveNodes
          scaleExtent={{ min: 0.1, max: 10 }}
        />
        <Tree data={mockData} onUpdate={onSecondUpdate} scaleExtent={{ min: 0.1, max: 10 }} />
      </div>
    );

    container.innerHTML = renderToString(element);
    act(() => {
      hydrate(element, container);
    });
    const [first, second] = container.querySelectorAll('.rd3t-svg');
    onFirstUpdate.mockClear();
    onSecondUpdate.mockClear();

    wheel(first.querySelector('circle'));
    expect(onFirstUpdate).not.toHaveBeenCalled();
    wheel(first.querySelector('.rd3t-g'));
    expect(first.__zoom.k).toBe(2);
    expect(second.__zoom.k).toBe(1);
    expect(onSecondUpdate).not.toHaveBeenCalled();

    wheel(second);
    expect(second.__zoom.k).toBe(2);
    expect(first.__zoom.k).toBe(2);
    expect(onFirstUpdate).toHaveBeenCalledTimes(1);
    expect(onSecondUpdate).toHaveBeenCalledTimes(1);
  });

  it('centers a node in the hydrated SVG and removes listeners on unmount', () => {
    let tree;
    const element = (
      <Tree
        ref={instance => {
          tree = instance;
        }}
        data={mockData}
        dimensions={{ width: 400, height: 300 }}
        centeringTransitionDuration={0}
      />
    );

    container.innerHTML = renderToString(element);
    act(() => {
      hydrate(element, container);
    });
    const svg = container.querySelector('.rd3t-svg');
    const point = tree.generateTree().nodes[0];
    act(() => {
      tree.centerNode(point);
    });
    expect(svg.__zoom).toMatchObject({ x: 200, y: 150, k: 1 });
    expect(svg.__on.some(listener => listener.name === 'zoom')).toBe(true);
    unmountComponentAtNode(container);
    expect((svg.__on || []).some(listener => listener.name === 'zoom')).toBe(false);
  });

  it('still binds zoom to a client-rendered tree', () => {
    const onUpdate = vi.fn();
    act(() => {
      render(
        <Tree data={mockData} onUpdate={onUpdate} scaleExtent={{ min: 0.1, max: 10 }} />,
        container
      );
    });
    const svg = container.querySelector('.rd3t-svg');
    onUpdate.mockClear();
    wheel(svg);
    expect(svg.__zoom.k).toBe(2);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});
