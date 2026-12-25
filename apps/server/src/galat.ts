import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Penolakan yang boleh dibaca pemakai. Kesalahan lain hanya masuk catatan server. */
export class Tolak extends Error {
  status: ContentfulStatusCode;
  galat: string;
  constructor(status: ContentfulStatusCode, galat: string, pesan: string) {
    super(pesan);
    this.status = status;
    this.galat = galat;
  }
}
