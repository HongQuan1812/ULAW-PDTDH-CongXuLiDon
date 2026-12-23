import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { FormTypeScheduleService } from './form-type-schedule.service';
import { FormTypesController } from './form-types.controller';
import { FormTypesService } from './form-types.service';
import { SubmitLinksController } from './submit-links.controller';
import { SubmitLinksService } from './submit-links.service';

@Module({
  imports: [FilesModule],
  controllers: [FormTypesController, SubmitLinksController],
  providers: [FormTypesService, FormTypeScheduleService, SubmitLinksService],
  exports: [FormTypesService],
})
export class FormTypesModule {}
