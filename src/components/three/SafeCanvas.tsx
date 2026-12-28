import { Component, type ReactNode } from 'react'
import { Canvas, type CanvasProps } from '@react-three/fiber'

import { webglAvailable } from '../../lib/webgl'

function Fallback() {
  return <div role="status" style={{ height: '100%', minHeight: 100, display: 'grid', placeItems: 'center', padding: 12, textAlign: 'center' }}>
    <div className="small muted">3D rendering requires WebGL 2. Enable hardware acceleration or try a supported browser.</div>
  </div>
}
class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Fallback /> : this.props.children }
}

export function SafeCanvas(props: CanvasProps) {
  return webglAvailable() ? <RenderBoundary><Canvas {...props} /></RenderBoundary> : <Fallback />
}
