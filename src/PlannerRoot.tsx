import { Component, type ReactNode } from 'react';
import App from './App';
import type { GameData } from './domain/types';

class StartupErrorBoundary extends Component<{children:ReactNode},{error:string|null}> {
  state = {error:null as string|null};
  static getDerivedStateFromError(error:Error) {return {error:error.message};}
  componentDidCatch(error:Error) {console.error('Planner failed:',error);}
  render() {return this.state.error ? <main className="startup-error" role="alert"><h1>The planner could not start.</h1><p>{this.state.error}</p><button onClick={()=>window.location.reload()}>Reload planner</button></main> : this.props.children;}
}

export { loadStartGame } from './load-start-game';

/** The complete start page. The build renders it to HTML; the browser hydrates the same tree. */
export function PlannerRoot({ game }: { game: GameData }) {
  return <StartupErrorBoundary><App initialGame={game} /></StartupErrorBoundary>;
}
