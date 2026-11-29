import { Injectable } from '@nestjs/common';
import { ComicStatus } from "./schemas/index.js";

@Injectable()
export class AppService {
  getHello(): string {
    return `Hello World! (${ComicStatus.DRAFT})`;
  }
}
