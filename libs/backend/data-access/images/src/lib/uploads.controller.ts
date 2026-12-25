import { AccessSessionService, Public } from '@be/iam';
import { Controller, ForbiddenException, Get, Headers, NotFoundException, Param, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { existsSync } from 'fs';
import { join } from 'path';
import { ImagesService } from './images.service';

@Controller('uploads')
export class UploadsController {
  constructor(
    private readonly imagesService: ImagesService,
    private readonly sessions: AccessSessionService,
  ) {}

  @Public()
  @Get('images/:year/:month/:filename')
  async serveUploadedFile(
    @Param('year') year: string,
    @Param('month') month: string,
    @Param('filename') filename: string,
    @Res() res: { sendFile: (path: string) => void },
    @Req() request: Request,
    @Headers('authorization') authHeader?: string
  ): Promise<void> {
    const filePath = join(process.cwd(), 'uploads', 'images', year, month, filename);

    if (!existsSync(filePath)) {
      throw new NotFoundException('Fichier non trouvé');
    }

    // Extraire le token depuis query params si présent
    const queryToken = (request.query as { token?: string }).token;

    // Vérifier la visibilité de l'image en base de données
    await this.checkImageVisibility(filename, authHeader, queryToken, request);

    res.sendFile(filePath);
  }

  @Public()
  @Get('images/:filename')
  async serveDirectFile(
    @Param('filename') filename: string,
    @Res() res: { sendFile: (path: string) => void },
    @Req() request: Request,
    @Headers('authorization') authHeader?: string
  ): Promise<void> {
    // Extraire le token depuis query params si présent
    const queryToken = (request.query as { token?: string }).token;

    // Vérifier la visibilité de l'image en base de données
    await this.checkImageVisibility(filename, authHeader, queryToken, request);

    // Recherche dans tous les répertoires année/mois
    const searchPaths = [
      // Année/mois courants
      join(process.cwd(), 'uploads', 'images', String(new Date().getFullYear()), String(new Date().getMonth() + 1).padStart(2, '0')),
      // Répertoire racine uploads/images (legacy)
      join(process.cwd(), 'uploads', 'images')
    ];

    for (const searchPath of searchPaths) {
      const filePath = join(searchPath, filename);
      if (existsSync(filePath)) {
        return res.sendFile(filePath);
      }
    }

    throw new NotFoundException('Fichier non trouvé');
  }

  /**
   * Vérifie si l'image peut être servie en fonction de sa visibilité
   * et de l'authentification de l'utilisateur
   */
  private async checkImageVisibility(
    filename: string,
    authHeader?: string,
    queryToken?: string,
    request?: Request
  ): Promise<void> {
    try {
      // Rechercher l'image en base de données par son nom de fichier
      const image = await this.imagesService.findImageByFilename(filename);

      if (!image) {
        // Si l'image n'existe pas en BDD, on autorise l'accès (mode legacy/public par défaut)
        console.log(`⚠️ Image ${filename} non trouvée en BDD, accès autorisé en mode legacy`);
        return;
      }

      // Si l'image est publique, autoriser l'accès
      if (image.isPublic) {
        console.log(`✅ Image publique ${filename} - accès autorisé`);
        return;
      }

      // Si l'image est privée, vérifier l'authentification via plusieurs méthodes
      console.log(`🔒 Image privée ${filename} - vérification de l'authentification`);

      const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
      const cookie = request?.cookies?.['accessToken'] || request?.cookies?.['token'];
      for (const token of [queryToken, bearer, cookie]) {
        if (typeof token !== 'string' || !token) continue;
        try {
          await this.sessions.verify(token);
          return;
        } catch {
          // A stale query parameter need not invalidate a valid cookie.
        }
      }
      throw new UnauthorizedException();
    } catch (error) {
      // Si c'est déjà une exception HTTP, la relancer
      if (error instanceof NotFoundException || error instanceof ForbiddenException || error instanceof UnauthorizedException) {
        throw error;
      }
      throw new ForbiddenException();
    }
  }
}
