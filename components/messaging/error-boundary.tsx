"use client";

import { Component, type ReactNode } from "react";

/** Local boundary so a bad ?conv= / ?listing= id shows a friendly panel instead of the route error page. */
export class PaneErrorBoundary extends Component<{ fallback: ReactNode; resetKey?: string | null; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { resetKey?: string | null }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
