import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { FormTypeScheduleService } from './form-type-schedule.service';
import { FormTypesController } from './form-types.controller';
import { FormTypesService } from './form-types.service';

@Module({ imports: [FilesModule], controllers: [FormTypesController], providers: [FormTypesService, FormTypeScheduleService], exports: [FormTypesService] })
export class FormTypesModule {}
