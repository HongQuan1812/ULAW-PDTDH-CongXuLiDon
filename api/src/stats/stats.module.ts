import { Module } from '@nestjs/common';
import { HolidaysModule } from '../holidays/holidays.module';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({ imports: [HolidaysModule], controllers: [StatsController], providers: [StatsService] })
export class StatsModule {}
