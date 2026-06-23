import { IsString, IsNotEmpty, IsOptional, IsUrl, IsArray, MaxLength } from 'class-validator';

export class V1RegisterWebhookDto {
  @IsUrl()
  @IsNotEmpty()
  url: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  events?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  secret?: string;
}
