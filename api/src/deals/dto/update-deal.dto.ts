import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class UpdateDealDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  matterReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  matterType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  jurisdiction?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  responsibleLawyer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  riskLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  aiStatus?: string;

  @IsOptional()
  @IsNumber()
  value?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsDateString()
  expectedCloseDate?: string;

  @IsOptional()
  @IsUUID('4')
  clientId?: string | null;
}
