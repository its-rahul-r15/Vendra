import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Admin Panel Uncaught Error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
          <Card className="max-w-lg w-full border-rose-200 shadow-xl">
            <CardContent className="p-8 text-center space-y-4">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
                <AlertTriangle className="size-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Application Notice</h3>
                <p className="text-xs text-slate-500 mt-1">
                  A temporary display error occurred while rendering this module.
                </p>
                {this.state.error?.message && (
                  <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-mono text-[11px] text-rose-700 line-clamp-2">
                    {this.state.error.message}
                  </p>
                )}
              </div>
              <Button onClick={this.handleReset}>
                <RotateCcw className="size-3.5" />
                <span>Recover Screen</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
