#!/usr/bin/env escript
%%! -noshell
-mode(compile).

main([Source, Dir]) ->
    try
        {URL, Name} = source(Source),
        {ok, _} = application:ensure_all_started(inets),
        {ok, _} = application:ensure_all_started(ssl),
        fetch(URL, Name, Dir),
        halt(0)
    catch
        Class:Reason ->
            io:format(standard_error, "Fetch failed: ~p:~p~n",
                      [Class, Reason]),
            halt(1)
    end;
main(_) ->
    io:format(standard_error, "Usage: escript lumina_fetch.escript spansh|edsm NEW_DIR~n", []),
    halt(2).

source("spansh") ->
    {"https://downloads.spansh.co.uk/galaxy.json.gz", "galaxy.json.gz"};
source("edsm") ->
    {"https://www.edsm.net/dump/systemsWithCoordinates.json.gz",
     "systemsWithCoordinates.json.gz"}.

fetch(URL, Name, Dir) ->
    Final = filename:join(Dir, Name),
    Part = Final ++ ".part",
    Manifest = filename:join(Dir, "manifest.json"),
    false = filelib:is_file(Final),
    false = filelib:is_file(Part),
    false = filelib:is_file(Manifest),
    Headers = [{"accept-encoding", "identity"}],
    Options = [{ssl, httpc:ssl_verify_host_options(true)},
               {connect_timeout, 30000}, {timeout, infinity},
               {autoredirect, false}],
    {ok, {{_, 200, _}, H, _}} =
        httpc:request(head, {URL, Headers}, Options, []),
    Size = list_to_integer(header("content-length", H, "0")),
    true = Size > 0,
    %% If a strong ETag is available, bind GET to HEAD's representation.
    ETag = header("etag", H, ""),
    GetHeaders = case ETag of
        [$" | _] -> [{"if-match", ETag} | Headers];
        _ -> Headers
    end,
    io:format("Fetching ~s (~p bytes)~n", [Name, Size]),
    {ok, saved_to_file} = httpc:request(get, {URL, GetHeaders},
                                       Options, [{stream, Part}]),
    Size = filelib:file_size(Part),
    Digest = verify_and_hash(Part),
    Record = #{<<"url">> => list_to_binary(URL),
               <<"archive">> => list_to_binary(Name),
               <<"bytes">> => Size,
               <<"sha256">> => Digest,
               <<"head_etag">> => list_to_binary(ETag),
               <<"verified_unix_seconds">> => erlang:system_time(second)},
    ok = file:write_file(Manifest ++ ".part", json:encode(Record), [sync]),
    ok = file:rename(Part, Final),
    ok = file:rename(Manifest ++ ".part", Manifest),
    io:format("Verified ~s SHA-256 ~s~n", [Final, Digest]).

header(Key, Headers, Default) ->
    case lists:keyfind(Key, 1, [{string:lowercase(K), V} || {K, V} <- Headers]) of
        {_, V} -> binary_to_list(iolist_to_binary(V));
        false -> Default
    end.

verify_and_hash(Path) ->
    {ok, F} = file:open(Path, [raw, binary, read, write]),
    try
        ok = file:sync(F),
        %% Check the gzip signature without decompressing anything.
        {ok, <<16#1f, 16#8b, 8>>} = file:read(F, 3),
        {ok, 0} = file:position(F, bof),
        binary:encode_hex(hash(F, crypto:hash_init(sha256)), lowercase)
    after
        ok = file:close(F)
    end.

hash(F, Context) ->
    case file:read(F, 1024 * 1024) of
        {ok, Bytes} -> hash(F, crypto:hash_update(Context, Bytes));
        eof -> crypto:hash_final(Context);
        {error, Reason} -> error({read_failed, Reason})
    end.
