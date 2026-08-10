using AutoMapper;
using Defender.Portal.Application.DTOs.FoodAdvisor;
using Defender.Portal.Application.Models.ApiRequests.FoodAdvisor;
using Defender.Portal.Application.Modules.FoodAdvisor.Queries;
using Defender.Portal.WebUI.Controllers;
using Defender.Portal.WebUI.Controllers.V1;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;

namespace Defender.Portal.Tests.Controllers;

public class FoodAdvisorControllerTests
{
    [Fact]
    public async Task ProcessApiCallAsync_WhenRequestIsNonNull_DispatchesAndMapsResponse()
    {
        var mediator = new Mock<IMediator>();
        mediator
            .Setup(item => item.Send(It.Is<object>(request => request.GetType() == typeof(MappingRequest) && ((MappingRequest)request).Value == "request"), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MappingResponse("response"));
        var controller = new TestApiController(mediator.Object, CreateMapper());

        var result = await controller.Process(new MappingRequest("request"));

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal("response", Assert.IsType<MappingResult>(ok.Value).Value);
        mediator.Verify(item => item.Send(It.Is<object>(request => request.GetType() == typeof(MappingRequest)), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetPreferences_WhenNoPreferencesExist_ReturnsNoContent()
    {
        var mediator = new Mock<IMediator>();
        mediator
            .Setup(item => item.Send(It.IsAny<GetPreferencesQuery>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((PortalPreferencesDto?)null);
        var controller = new FoodAdvisorController(
            mediator.Object,
            CreateMapper(),
            Mock.Of<Application.Common.Interfaces.Wrappers.IPersonalFoodAdvisorWrapper>());

        var result = await controller.GetPreferences(CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        mediator.Verify(item => item.Send(It.IsAny<GetPreferencesQuery>(), CancellationToken.None), Times.Once);
    }

    private static IMapper CreateMapper()
    {
        var configuration = new MapperConfiguration(
            config => config.CreateMap<MappingResponse, MappingResult>(),
            new NullLoggerFactory());
        return configuration.CreateMapper();
    }

    private sealed class TestApiController(IMediator mediator, IMapper mapper) : BaseApiController(mediator, mapper)
    {
        public Task<ActionResult> Process(MappingRequest request) => ProcessApiCallAsync<MappingRequest, MappingResult>(request);
    }

    private sealed record MappingRequest(string Value) : IRequest<MappingResponse>;

    private sealed record MappingResponse(string Value);

    private sealed record MappingResult(string Value);
}
