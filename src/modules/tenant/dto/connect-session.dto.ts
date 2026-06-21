import { IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';

export class V1ConnectSessionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  webhookUrl?: string;
}
