/**
 * Integrity flag vocabulary shared by the engine, result tokens and siteverify responses.
 *
 * Soft flags are recorded on otherwise valid sessions:
 *   left_test         – at least one window blur / hidden-tab leave was reported
 *   rapid_response    – an answer arrived faster than humanly plausible
 *   synthetic_input   – the widget reported untrusted (script-generated) input events
 *   timeout           – an item was unanswered or exceeded its time budget
 *
 * Hard flags appear only on invalidated sessions:
 *   left_test_multiple   – two or more leave events
 *   automation_suspected – rapid responses or synthetic input contributed to invalidation
 */
export type IntegrityFlag =
  | 'left_test'
  | 'left_test_multiple'
  | 'rapid_response'
  | 'synthetic_input'
  | 'timeout'
  | 'automation_suspected';

export type IntegrityStatus = 'passed' | 'failed';

export const INTEGRITY_FLAGS: readonly IntegrityFlag[] = [
  'left_test',
  'left_test_multiple',
  'rapid_response',
  'synthetic_input',
  'timeout',
  'automation_suspected',
];

export function addFlag(flags: IntegrityFlag[], flag: IntegrityFlag): void {
  if (!flags.includes(flag)) flags.push(flag);
}

export function sortFlags(flags: readonly IntegrityFlag[]): IntegrityFlag[] {
  const order = INTEGRITY_FLAGS;
  return [...flags].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}
