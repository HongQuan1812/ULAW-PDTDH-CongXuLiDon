import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { CiteReaderService } from './cite-reader.service';
import { OcrController } from './ocr.controller';
import { OcrFilesService } from './ocr-files.service';
import { OcrService } from './ocr.service';

@Module({ imports: [FilesModule], controllers: [OcrController], providers: [OcrService, OcrFilesService, CiteReaderService], exports: [CiteReaderService] })
export class OcrModule {}
