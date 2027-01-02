import { Module } from '@nestjs/common';
import { LabelSuggestionsController } from './label-suggestions.controller';
import { LabelSuggestionsService } from './label-suggestions.service';

@Module({ controllers: [LabelSuggestionsController], providers: [LabelSuggestionsService] })
export class LabelSuggestionsModule {}
