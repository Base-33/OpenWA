import { IsString, IsNotEmpty, IsOptional, IsIn, IsUrl, MaxLength } from 'class-validator';

export class V1SendMediaDto {
  @IsString()
  @IsNotEmpty()
  chatId: string;

  @IsUrl()
  @IsNotEmpty()
  mediaUrl: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['image', 'video', 'audio', 'document', 'sticker'])
  mediaType: 'image' | 'video' | 'audio' | 'document' | 'sticker';

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  caption?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  filename?: string;
}
