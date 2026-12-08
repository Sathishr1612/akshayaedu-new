import { ErrorState } from './States';
export type Msg = { ok: boolean; text: string } | null;
export const Notice = ({ msg }: { msg: Msg }) => !msg ? null :
  msg.ok ? <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{msg.text}</p> : <ErrorState message={msg.text} />;
