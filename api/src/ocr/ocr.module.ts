import { Module } from '@nestjs/common';
import { CiteReaderService } from './cite-reader.service';
import { OcrController } from './ocr.controller';
import { OcrService } from './ocr.service';

@Module({ controllers: [OcrController], providers: [OcrService, CiteReaderService], exports: [CiteReaderService] })
export class OcrModule {}
