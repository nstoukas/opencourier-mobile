import { NoteStop } from '@app/types/types';

export type LoginParams = {
  email: string;
  password: string;
  rememberLogin?: boolean;
};

export type AccessToken = {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
};

export type LoginResponse = {
  error: boolean;
  result: {
    email: string;
    role: string[];
    id: string;
    session: AccessToken;
  };
};

// Spec 0053 (AC-2): a note on one stop of a held job; the server works out the point. `confirmed`
// means the rider saw the personal data warning and chose Save anyway (AC-4).
export type NewCommentParams = {
  note: string;
  deliveryId: string;
  stop: NoteStop;
  confirmed?: boolean;
};

export type OrderServiceReponse = {
  data: any;
  error: any;
};
