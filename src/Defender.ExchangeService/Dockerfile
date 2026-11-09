FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS build
WORKDIR /source

COPY Directory.Build.* Directory.Packages.* ./
COPY .editorconfig ./
COPY Defender.ExchangeService/src/WebApi/WebApi.csproj Defender.ExchangeService/src/WebApi/
COPY Defender.ExchangeService/src/WebApi/packages.lock.json Defender.ExchangeService/src/WebApi/
RUN dotnet restore Defender.ExchangeService/src/WebApi/WebApi.csproj --locked-mode

COPY Defender.ExchangeService/src/WebApi/ Defender.ExchangeService/src/WebApi/
WORKDIR /source/Defender.ExchangeService/src/WebApi
RUN dotnet publish WebApi.csproj --configuration Release --output /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine AS runtime
ENV ASPNETCORE_HTTP_PORTS=8080
WORKDIR /app
RUN apk add --no-cache wget \
    && addgroup -S -g 10001 appgroup \
    && adduser -S -D -H -u 10001 -G appgroup appuser
COPY --from=build --chown=10001:10001 /app/publish ./

EXPOSE 8080
USER 10001:10001
ENTRYPOINT ["dotnet", "Defender.ExchangeService.WebApi.dll"]
