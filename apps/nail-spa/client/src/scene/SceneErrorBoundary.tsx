import React from 'react';
import { WebGLUnavailableNotice } from './WebGLUnavailableNotice';

interface SceneErrorBoundaryState {
  hasError: boolean;
}

/** Keeps a 3D failure (lost / blocked WebGL context) inside the stage instead of blanking the app. */
export class SceneErrorBoundary extends React.Component<React.PropsWithChildren, SceneErrorBoundaryState> {
  public state: SceneErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error): void {
    console.error('[nail-spa] 3D scene crashed, showing the WebGL notice', error);
  }

  public render(): React.ReactNode {
    return this.state.hasError ? <WebGLUnavailableNotice /> : this.props.children;
  }
}
