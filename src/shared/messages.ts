export type RuntimeMessage =
  | { type: 'MODEGRID_REGISTER_TAB' }
  | { type: 'MODEGRID_EXIT_TO_URL'; url: string };

export interface RegisterTabResponse {
  ok: boolean;
  tabId?: number;
}

export interface ExitToUrlResponse {
  ok: boolean;
}
