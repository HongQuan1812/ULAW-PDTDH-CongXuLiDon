import { Module } from '@nestjs/common';
import { StudentDirectoryModule } from '../student-directory/student-directory.module';
import { SchoolScheduleController } from './school-schedule.controller';
import { SchoolScheduleService } from './school-schedule.service';

@Module({ imports: [StudentDirectoryModule], controllers: [SchoolScheduleController], providers: [SchoolScheduleService] })
export class SchoolScheduleModule {}
