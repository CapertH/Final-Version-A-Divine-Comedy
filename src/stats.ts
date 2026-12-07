// Telemetry collected during one boss phase, summed over all fighters;
// the boss "reads" this to decide its next patch.
export interface PhaseStats {
  hitsTaken: number;
  stillTime: number; // seconds without movement input
  farTime: number; // seconds spent far from the boss (kiting)
  nearTime: number; // seconds spent close to the boss
  duration: number; // seconds, per living fighter
}

export const emptyStats = (): PhaseStats => ({
  hitsTaken: 0,
  stillTime: 0,
  farTime: 0,
  nearTime: 0,
  duration: 0,
});
